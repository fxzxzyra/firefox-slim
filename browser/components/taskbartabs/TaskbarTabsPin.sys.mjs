/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

let lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  TaskbarTabsUtils:
    "moz-src:///browser/components/taskbartabs/TaskbarTabsUtils.sys.mjs",
});

ChromeUtils.defineLazyGetter(lazy, "logConsole", () => {
  return console.createInstance({
    prefix: "TaskbarTabs",
    maxLogLevel: "Warn",
  });
});

/**
 * Provides functionality to pin and unping Taskbar Tabs.
 */
export const TaskbarTabsPin = {
  /**
   * Pins the provided Taskbar Tab to the taskbar.
   *
   * @param {TaskbarTab} aTaskbarTab - A Taskbar Tab to pin to the taskbar.
   * @param {imgIContainer} aIcon - The icon to show with this Taskbar Tab.
   * @param {object} [aDetails] - Additional options for this pin.
   * @param {DOMWindow} [aDetails.window] - The window to associate any UI with.
   * @returns {Promise<{shortcut: ?string, rejected: boolean}>} The path to the
   * created shortcut, and whether the user or system rejected the pin request.
   */
  async pinTaskbarTab(aTaskbarTab, aIcon, { window = null } = {}) {
    lazy.logConsole.info("Pinning Taskbar Tab to the taskbar.");

    let shortcut = null;
    let rejected = false;
    try {
      let iconPath = await createTaskbarIcon(aTaskbarTab, aIcon);

      shortcut = await createShortcut(aTaskbarTab, iconPath, window);

      Glean.webApp.pin.record({ result: "Success" });
    } catch (e) {
      rejected = e.name === "AbortError";
      if (!rejected) {
        lazy.logConsole.error(`An error occurred while pinning: ${e.message}`);
      }
      Glean.webApp.pin.record({
        result: rejected ? "Rejected" : (e.name ?? "Unknown exception"),
      });
    }

    return { shortcut, rejected };
  },

  /**
   * Unpins the provided Taskbar Tab from the taskbar.
   *
   * @param {TaskbarTab} aTaskbarTab - The Taskbar Tab to unpin from the taskbar.
   * @returns {Promise} Resolves once finished.
   */
  async unpinTaskbarTab(aTaskbarTab) {
    let removalError = null;
    try {
      lazy.logConsole.info("Unpinning Taskbar Tab from the taskbar.");
      let relativePath = aTaskbarTab.shortcutRelativePath;
      let iconFile = getIconFile(aTaskbarTab);
      let deleteShortcut = relativePath
        ? lazy.ShellService.deleteLinuxDesktopEntry(
            relativePath.replace(/\.desktop$/, "")
          )
        : Promise.resolve();
      await Promise.all([deleteShortcut, IOUtils.remove(iconFile.path)]);
    } catch (e) {
      lazy.logConsole.error(
        `An error occurred while uninstalling: ${e.message}`
      );
      removalError = e;
    }

    Glean.webApp.unpin.record({
      removal_result: removalError
        ? (removalError.name ?? "Unknown exception")
        : "Success",
    });
  },
};

/**
 * Fetches the favicon from the provided Taskbar Tab's start url, and saves it
 * to an icon file.
 *
 * @param {TaskbarTab} aTaskbarTab - The Taskbar Tab to generate an icon file for.
 * @param {imgIContainer} aIcon - The icon to associate with this Taskbar Tab.
 * @returns {Promise<nsIFile>} The created icon file.
 */
async function createTaskbarIcon(aTaskbarTab, aIcon) {
  lazy.logConsole.info("Creating Taskbar Tabs shortcut icon.");

  let iconFile = getIconFile(aTaskbarTab);

  lazy.logConsole.debug(`Using icon path: ${iconFile.path}`);

  await IOUtils.makeDirectory(iconFile.parent.path);

  await lazy.ShellService.writeShortcutIcon(iconFile, aIcon);

  return iconFile;
}

/**
 * Creates a shortcut that opens Firefox with relevant Taskbar Tabs flags.
 *
 * @param {TaskbarTab} aTaskbarTab - The Taskbar Tab to generate a shortcut for.
 * @param {nsIFile} aFileIcon - The icon file to use for the shortcut.
 * @param {DOMWindow?} aWindow - The window to associate any UI with, or null
 * if no window is available.
 * @returns {Promise<string>} The path to the created shortcut.
 */
async function createShortcut(aTaskbarTab, aFileIcon, aWindow) {
  lazy.logConsole.info("Creating Taskbar Tabs shortcut.");

  let profileFolder = Services.dirsvc.get("ProfD", Ci.nsIFile);

  let args = [
    "-taskbar-tab",
    aTaskbarTab.id,
    "-new-window",
    aTaskbarTab.startUrl, // In case Taskbar Tabs is disabled, provide fallback url.
    "-profile",
    profileFolder.path,
    "-container",
    aTaskbarTab.userContextId.toString(),
  ];

  let appId = lazy.TaskbarTabsUtils._determineNewDesktopEntryName(
    aTaskbarTab.id
  );
  await lazy.ShellService.createLinuxDesktopEntry(
    appId,
    aTaskbarTab.name,
    args,
    aFileIcon.path,
    { window: aWindow }
  );
  return appId + ".desktop";
}

/**
 * Generates a file path to use for the Taskbar Tab icon file.
 *
 * @param {TaskbarTab} aTaskbarTab - A Taskbar Tab to generate an icon file path for.
 * @returns {nsIFile} The icon file path for the Taskbar Tab.
 */
function getIconFile(aTaskbarTab) {
  let iconPath = lazy.TaskbarTabsUtils.getTaskbarTabsFolder();
  iconPath.append("icons");
  iconPath.append(
    aTaskbarTab.id + "." + lazy.ShellService.shortcutIconType.extension
  );
  return iconPath;
}
