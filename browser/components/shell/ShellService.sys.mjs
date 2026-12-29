/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "imgTools",
  "@mozilla.org/image/tools;1",
  Ci.imgITools
);

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "iniParserFactory",
  "@mozilla.org/xpcom/ini-parser-factory;1",
  Ci.nsIINIParserFactory
);

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "gioService",
  "@mozilla.org/gio-service;1",
  Ci.nsIGIOService
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "DESKTOP_ENTRY_API",
  "browser.shell.desktop-entry-api",
  "disabled"
);

/**
 * Browser-facing system queries and desktop entry management for Linux.
 */
export const ShellService = {
  async isDefaultBrowserAsync() {
    return this.nativeService
      ? await this.nativeService.isDefaultBrowserAsync()
      : false;
  },

  get shortcutIconType() {
    return { extension: "png", mimeType: "image/png" };
  },

  /**
   * Writes a 256 × 256 PNG for a desktop entry.
   *
   * @param {nsIFile} file - The file to write to.
   * @param {imgIContainer} imgContainer - The container holding the image.
   */
  async writeShortcutIcon(file, imgContainer) {
    let stream = lazy.imgTools.encodeScaledImage(
      imgContainer,
      ShellService.shortcutIconType.mimeType,
      256,
      256
    );
    let streamSize = stream.available();

    let bis = Cc["@mozilla.org/binaryinputstream;1"].createInstance(
      Ci.nsIBinaryInputStream
    );
    bis.setInputStream(stream);
    let newByteArray = new Uint8Array(streamSize);
    bis.readArrayBuffer(streamSize, newByteArray.buffer);
    await IOUtils.write(file.path, newByteArray);
  },

  /**
   * Creates a new Linux desktop entry for the current user.
   *
   * A Linux desktop entry is an INI-like file that complies with the
   * freedesktop.org Desktop Entry Specification [0].
   *
   * [0]: https://specifications.freedesktop.org/desktop-entry/latest/
   *
   * @param {string} appId - The application ID that this desktop entry will be
   * used for. This should match the app_id or WM_CLASS that will be associated
   * with the window.
   * @param {string} title - The default user-visible name of the desktop
   * entry. (Localization is currently not supported.)
   * @param {string[]} argv - Arguments that should be passed to the Firefox
   * executable.
   * @param {string} iconPath - Path to the icon that should be associated with
   * the desktop entry.
   */
  async createLinuxDesktopEntry(
    appId,
    title,
    argv,
    iconPath,
    { window = null } = {}
  ) {
    let ini = lazy.iniParserFactory.createINIParser();
    ini.QueryInterface(Ci.nsIINIParserWriter);

    // https://specifications.freedesktop.org/desktop-entry/latest/file-naming
    let isValidSegment = segment =>
      !!segment.match(/^[A-Za-z-_][A-Za-z0-9-_]*$/);
    let segments = appId.split(".");
    if (!segments || segments.map(isValidSegment).includes(false)) {
      throw new Error(`Desktop entry ID '${appId}' is invalid`);
    }

    ini.setString("Desktop Entry", "Type", "Application");
    ini.setString("Desktop Entry", "Version", "1.5");
    ini.setString("Desktop Entry", "Name", title);
    ini.setString("Desktop Entry", "Icon", iconPath);

    // All desktop files made with this must run the Firefox executable.
    const executable = Services.dirsvc.get("XREExeF", Ci.nsIFile).path;

    // https://specifications.freedesktop.org/desktop-entry/latest/exec-variables
    // (\x60 = backtick, \x24 = dollar sign, \x22 = double quote, and
    // \x5c = backslash; escaped to avoid messing with syntax highlighting)
    const escapeArg = arg => arg.replaceAll(/[\x60\x24\x22\x5c]/g, "\\$&");

    ini.setString(
      "Desktop Entry",
      "Exec",
      [executable, ...argv].map(arg => `"${escapeArg(arg)}"`).join(" ")
    );

    switch (this.desktopEntryApi) {
      case "filesystem": {
        const path = ShellService._getLinuxDesktopEntryPath(appId);
        await IOUtils.makeDirectory(PathUtils.parent(path));
        await IOUtils.writeUTF8(path, ini.writeToString());
        return;
      }
      case "dynamiclauncher":
        await this.nativeService.requestInstallDynamicLauncher(appId, ini, window);
        return;
      default:
        throw new Error(
          "createLinuxDesktopEntry called when managing desktop entries is disabled"
        );
    }
  },

  /**
   * Removes the Linux desktop entry given its app ID.
   *
   * This only removes entries within XDG_DATA_HOME as it is now, i.e. system
   * shortcuts will not be removed.
   *
   * @param {string} appId - The appId given to createLinuxDesktopEntry.
   */
  async deleteLinuxDesktopEntry(appId) {
    switch (this.desktopEntryApi) {
      case "filesystem":
        await IOUtils.remove(ShellService._getLinuxDesktopEntryPath(appId));
        return;
      case "dynamiclauncher":
        await this.nativeService.requestUninstallDynamicLauncher(appId);
        return;
      default:
        throw new Error(
          "deleteLinuxDesktopEntry called when managing desktop entries is disabled"
        );
    }
  },

  get desktopEntryApi() {
    let pref = lazy.DESKTOP_ENTRY_API;
    if (["filesystem", "dynamiclauncher"].includes(pref)) {
      return pref;
    }

    if (pref === "disabled") {
      return null;
    }

    // If we don't recognize the pref, use the default for the current sandbox.
    if (lazy.gioService.isRunningUnderSnap) {
      // bug 2019115
      return null;
    } else if (lazy.gioService.isRunningUnderFlatpak) {
      return "dynamiclauncher";
    }

    return "filesystem";
  },

  /**
   * Determines the location of a Linux desktop entry given its app ID.
   *
   * @param {string} appId - The basename of the desktop file's name.
   * @returns {string} The path to the desktop entry.
   */
  _getLinuxDesktopEntryPath(appId) {
    if (this.desktopEntryApi !== "filesystem") {
      throw new Error(
        "Use DynamicLauncher instead of _getLinuxDesktopEntryPath when sandboxed"
      );
    }

    // TODO is there any way to reuse existing logic for this?
    // Find the location of ~/.local/share/applications.
    let dataHome = Services.env.get("XDG_DATA_HOME");
    if (!dataHome || !PathUtils.isAbsolute(dataHome)) {
      let home = Services.dirsvc.get("Home", Ci.nsIFile);
      dataHome = PathUtils.join(home.path, ".local", "share");
    }

    return PathUtils.join(dataHome, "applications", `${appId}.desktop`);
  },
};

XPCOMUtils.defineLazyServiceGetter(
  ShellService,
  "nativeService",
  "@mozilla.org/browser/shell-service;1",
  Ci.nsIGNOMEShellService
);
