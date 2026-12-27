/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
const loggersByName = new Map();

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserUtils: "resource://gre/modules/BrowserUtils.sys.mjs",
  Log: "resource://gre/modules/Log.sys.mjs",
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
});

// Configure logging level via this pref
const LOGGING_PREF = "browser.tabs.firefox-view.logLevel";

export const MAX_TABS_FOR_RECENT_BROWSING = 5;

/**
 * Get or create a logger, whose log-level is controlled by a pref
 *
 * @param {string} loggerName - Creating named loggers helps differentiate log messages from different
                                components or features.
 */

export function getLogger(loggerName) {
  if (!loggersByName.has(loggerName)) {
    let logger = lazy.Log.repository.getLogger(`FirefoxView.${loggerName}`);
    logger.manageLevelFromPref(LOGGING_PREF);
    logger.addAppender(
      new lazy.Log.ConsoleAppender(new lazy.Log.BasicFormatter())
    );
    loggersByName.set(loggerName, logger);
  }
  return loggersByName.get(loggerName);
}

export function escapeHtmlEntities(text) {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function navigateToLink(
  e,
  url = e.originalTarget.url,
  { forceNewTab = true } = {}
) {
  let currentWindow = e.target.documentGlobal.browsingContext.topChromeWindow;
  if (currentWindow.openTrustedLinkIn) {
    const originalEvent = e.detail.originalEvent;
    const isModifierClick =
      lazy.AppConstants.platform == "macosx"
        ? originalEvent?.metaKey
        : originalEvent?.ctrlKey;
    let where;

    if (isModifierClick) {
      where = "tab";
    } else {
      where = lazy.BrowserUtils.whereToOpenLink(originalEvent, false, true);
      if (where == "current" && forceNewTab) {
        where = "tab";
      }
    }
    currentWindow.openTrustedLinkIn(url, where, {
      inBackground: isModifierClick,
    });
  }
}
