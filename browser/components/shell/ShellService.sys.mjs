/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {

  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",

});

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

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "mimeService",
  "@mozilla.org/mime;1",
  Ci.nsIMIMEService
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "DESKTOP_ENTRY_API",
  "browser.shell.desktop-entry-api",
  "disabled"
);

ChromeUtils.defineLazyGetter(lazy, "log", () => {
  let { ConsoleAPI } = ChromeUtils.importESModule(
    "resource://gre/modules/Console.sys.mjs"
  );
  let consoleOptions = {
    // tip: set maxLogLevel to "debug" and use log.debug() to create detailed
    // messages during development. See LOG_LEVELS in Console.sys.mjs for details.
    maxLogLevel: "error",
    maxLogLevelPref: "browser.shell.loglevel",
    prefix: "ShellService",
  };
  return new ConsoleAPI(consoleOptions);
});

/**
 * Internal functionality to save and restore the docShell.allow* properties.
 */
let ShellServiceInternal = {
  /**
   * Used to determine whether or not to offer "Set as desktop background"
   * functionality. Even if shell service is available it is not
   * guaranteed that it is able to set the background for every desktop
   * which is especially true for Linux with its many different desktop
   * environments.
   */
  get canSetDesktopBackground() {
    if (this.shellService) {
      return this.shellService.canSetDesktopBackground;
    }
    return false;
  },

  /**
   * Used to determine based on the creation date of the home folder how old a
   * user profile is (and NOT the browser profile).
   */
  async getOSUserProfileAgeInDays() {
    let currentDate = new Date();
    let homeFolderCreationDate = new Date(
      (await IOUtils.stat(Services.dirsvc.get("Home", Ci.nsIFile).path))
        .creationTime
    );
    // Round and return the age (=difference between today and creation) to a
    // resolution of days.
    return Math.round(
      (currentDate - homeFolderCreationDate) /
        1000 / // ms
        60 / // sec
        60 / // min
        24 // hours
    );
  },

  /**
   * Used to determine whether or not to show a "Set Default Browser"
   * query dialog. This attribute is true if the application is starting
   * up and "browser.shell.checkDefaultBrowser" is true, otherwise it
   * is false.
   */
  _checkedThisSession: false,
  get shouldCheckDefaultBrowser() {
    // If we've already checked, the browser has been started and this is a
    // new window open, and we don't want to check again.
    if (this._checkedThisSession) {
      return false;
    }

    if (!Services.prefs.getBoolPref("browser.shell.checkDefaultBrowser")) {
      return false;
    }

    return true;
  },

  set shouldCheckDefaultBrowser(shouldCheck) {
    Services.prefs.setBoolPref(
      "browser.shell.checkDefaultBrowser",
      !!shouldCheck
    );
  },

  _attemptedSetDefaultThisSession: false,
  get attemptedSetDefaultThisSession() {
    return this._attemptedSetDefaultThisSession;
  },

  isDefaultBrowser(startupCheck, forAllTypes) {
    // If this is the first browser window, maintain internal state that we've
    // checked this session (so that subsequent window opens don't show the
    // default browser dialog).
    if (startupCheck) {
      this._checkedThisSession = true;
    }
    if (this.shellService) {
      return this.shellService.isDefaultBrowser(forAllTypes);
    }
    return false;
  },

  /**
   * Asynchronously determines whether Firefox is the default browser.
   *
   * New callers should prefer this method over isDefaultBrowser(). The
   * synchronous version may be removed once existing callers have been
   * migrated to the asynchronous API. See bug 2074009.
   *
   */
  isDefaultBrowserAsync(startupCheck, forAllTypes) {
    // If this is the first browser window, maintain internal state that we've
    // checked this session (so that subsequent window opens don't show the
    // default browser dialog).
    if (startupCheck) {
      this._checkedThisSession = true;
    }
    if (this.shellService) {
      return this.shellService.isDefaultBrowserAsync(forAllTypes);
    }
    return false;
  },

  // override nsIShellService.setDefaultBrowser() on the ShellService proxy.
  async setDefaultBrowser(forAllUsers) {
    if (!Services.policies.isAllowed("setDefaultBrowser")) {
      lazy.log.warn("Setting the default browser is disallowed by policy");
      return;
    }

    this._attemptedSetDefaultThisSession = true;

    this.shellService.setDefaultBrowser(forAllUsers);

  },

  async setAsDefault() {
    let setAsDefaultError = false;
    try {
      await ShellService.setDefaultBrowser(false);
    } catch (ex) {
      setAsDefaultError = true;
      console.error(ex);
    }
    // Here isUserDefault and setUserDefaultError appear
    // to be inverse of each other, but that is only because this function is
    // called when the browser is set as the default. During startup we record
    // the isUserDefault value without recording setUserDefaultError.
    Glean.browser.isUserDefault[!setAsDefaultError ? "true" : "false"].add();
    Glean.browser.setDefaultError[setAsDefaultError ? "true" : "false"].add();
  },

  get shortcutIconType() {
    return { extension: "png", mimeType: "image/png" };
  },

  /**
   * This function can be used to convert compatible image formats into icons
   * compatible with the createShortcut function.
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
   * freedesktop.org Desktop Entry Specification [0]. It's similar to a Windows
   * shortcut, and it can appear on the desktop or application menus on
   * supported environments.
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
    argv.unshift(await ShellService._findStartupCommand());

    // https://specifications.freedesktop.org/desktop-entry/latest/exec-variables
    // (\x60 = backtick, \x24 = dollar sign, \x22 = double quote, and
    // \x5c = backslash; escaped to avoid messing with syntax highlighting)
    const escapeArg = arg => arg.replaceAll(/[\x60\x24\x22\x5c]/g, "\\$&");

    ini.setString(
      "Desktop Entry",
      "Exec",
      argv.map(arg => `"${escapeArg(arg)}"`).join(" ")
    );

    switch (this.desktopEntryApi) {
      case "filesystem":
        await IOUtils.writeUTF8(
          ShellService._getLinuxDesktopEntryPath(appId),
          ini.writeToString()
        );
        return;
      case "dynamiclauncher":
        await ShellService.requestInstallDynamicLauncher(appId, ini, window);
        return;
      default:
        throw new Error(
          "createLinuxDesktopEntry called when managing desktop entries is disabled"
        );
    }
  },

  /**
   * Tries to find a command that will reliably start this installation,
   * using the information in argv[0] if possible.
   *
   * For example, on NixOS the installation directory changes each update, so
   * we should use '/run/current-system/sw/bin/firefox', and that itself points
   * to a script which configures LD_LIBRARY_PATH so all of the dependencies
   * can be found. See bug 2021897. If we referred to the executable directly,
   * it'd point to a stale version and might be missing libraries
   *
   * Note that this won't handle cases where the script redirects over, like:
   *     #!/bin/sh
   *     exec ./firefox-bin "$@"
   * since there's no good way to tell that this runs the current installation.
   *
   * To find the best command, we look at how the browser was run initially. If
   * argv[0] is provided, the return value will either be
   *   - argv[0] itself;
   *   - the absolute path of argv[0]; or
   *   - the absolute path of a symlink _to_ argv[0] (e.g. 'firefox' or
   *     'firefox-esr').
   *
   * If argv[0] is not provided, the return value will be
   *   - the absolute path of the executable; or
   *   - the absolute path of a symlink _to_ the executable (e.g. 'firefox' or
   *     'firefox-nightly').
   *
   * This can't be perfect, but the goal is to get the best command possible.
   *
   * @returns {string} A path that, when run, should reliably start the
   * browser.
   */
  async _findStartupCommand() {
    let executableFile = Services.dirsvc.get("XREExeF", Ci.nsIFile);

    let wanted = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    let argv0 = ShellService.getArgv0();
    try {
      wanted.initWithPath(argv0);
    } catch (e) {
      if (argv0.includes("/")) {
        wanted.setRelativePath(
          Services.dirsvc.get("CurWorkD", Ci.nsIFile),
          argv0
        );
      } else {
        if (argv0 !== "") {
          // argv[0] doesn't seem to be a path to anything, so assume it's just
          // a command itself. If it seems to be present in the PATH, roll with
          // it, otherwise fall back to the executable.
          try {
            await lazy.Subprocess.pathSearch(argv0);
            return argv0; // if it doesn't throw
          } catch (inner) {}
        }

        // If that didn't work, or it's empty, just refer to the executable
        // directly.
        wanted.initWithFile(executableFile);
      }
    }

    let candidates = [
      wanted.leafName,
      // e.g. 'firefox-nightly'
      AppConstants.MOZ_APP_NAME + "-" + AppConstants.MOZ_UPDATE_CHANNEL,
      // e.g. 'firefox'
      AppConstants.MOZ_APP_NAME,
    ];

    let lookupPromises = candidates.map(cmd => lazy.Subprocess.pathSearch(cmd));
    let results = await Promise.allSettled(lookupPromises);

    let file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    for (const { value } of results.filter(got => got.status === "fulfilled")) {
      // See if it's a symlink to this installation.
      file.initWithPath(value);

      try {
        // TODO: I think this is main thread I/O, but it looks like there's
        // no good way around it...?
        file.initWithPath(file.target);
      } catch (e) {
        // If that fails, look at the file itself (e.g. if the installation
        // directory is in $PATH).
      }

      if (file.equals(wanted)) {
        return PathUtils.filename(value);
      }
    }

    return wanted.path;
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
        await ShellService.requestUninstallDynamicLauncher(appId);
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

  /**
   * Sets the desktop background for the current user to the given image.
   *
   * Note that this doesn't check enterprise policies, etc.; that's considered
   * the caller's responsibility.
   *
   * @param {CanvasImageSource} drawable - The image to set.
   * @param {number} width - The width of `drawable`.
   * @param {number} height - The height of `drawable`.
   * @param {number} position - The position of the desktop background on the
   * display. This should be one of the BACKGROUND_* properties in
   * nsIShellService.
   */
  async setDesktopBackground(drawable, width, height, position) {
    let canvas = new OffscreenCanvas(width, height);
    let ctx = canvas.getContext("2d");
    ctx.drawImage(drawable, 0, 0);

    let [bytes, file] = await Promise.all([
      canvas.convertToBlob({ type: "image/png" }).then(blob => blob.bytes()),
      this._getDesktopBackgroundFile(),
    ]);

    await IOUtils.write(file.path, bytes);
    this.setDesktopBackgroundFile(file, position);
  },

  /**
   * Gets the path which will be used for the image saved by
   * setDesktopBackground. This is mainly separated so it can be used and
   * stubbed out by tests.
   *
   * @returns {nsIFile} The file which will be used for the background image.
   */
  async _getDesktopBackgroundFile() {
    let leafName = await new Localization([
      "browser/setDesktopBackground.ftl",
    ]).formatValue("set-desktop-background-filename");

    leafName = lazy.mimeService.validateFileNameForSaving(
      leafName + ".png",
      "image/png",
      Ci.nsIMIMEService.VALIDATE_SANITIZE_ONLY
    );

    let file = Services.dirsvc.get("AppRegD", Ci.nsIFile);
    file.append(leafName);
    return file;
  },
};

XPCOMUtils.defineLazyServiceGetter(
  ShellServiceInternal,
  "shellService",
  "@mozilla.org/browser/shell-service;1",
  Ci.nsIGNOMEShellService
);

/**
 * The external API exported by this module.
 */
export var ShellService = new Proxy(ShellServiceInternal, {
  get(target, name) {
    if (name in target) {
      return target[name];
    }
    // n.b. If a native shell interface member is not present on `shellService`,
    // it may be necessary to query the native interface.
    if (target.shellService && name in target.shellService) {
      return target.shellService[name];
    }
    lazy.log.warn(
      `${name.toString()} not found in ShellService: ${target.shellService}`
    );
    return undefined;
  },
});
