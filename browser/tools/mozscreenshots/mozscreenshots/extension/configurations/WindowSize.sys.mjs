/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { TestUtils } from "resource://testing-common/TestUtils.sys.mjs";

export var WindowSize = {
  init() {
    Services.prefs.setBoolPref("browser.fullscreen.autohide", false);
  },

  async setWindowState(win, state) {
    const fullscreen = state === win.STATE_FULLSCREEN;
    if (win.fullScreen !== fullscreen) {
      win.fullScreen = fullscreen;
    }
    await TestUtils.waitForCondition(
      () =>
        (win.windowState === win.STATE_FULLSCREEN) === fullscreen &&
        win.document.documentElement.hasAttribute("inFullscreen") === fullscreen,
      "Waiting for fullscreen transition"
    );

    if (win.windowState === state) {
      return;
    }
    if (state === win.STATE_MAXIMIZED) {
      win.maximize();
    } else {
      win.restore();
    }
    await TestUtils.waitForCondition(
      () => win.windowState === state,
      "Waiting for window state change"
    );
  },

  configurations: {
    maximized: {
      selectors: [":root"],
      async applyConfig() {
        const win = Services.wm.getMostRecentWindow("navigator:browser");
        await WindowSize.setWindowState(win, win.STATE_MAXIMIZED);
      },
    },
    normal: {
      selectors: [":root"],
      async applyConfig() {
        const win = Services.wm.getMostRecentWindow("navigator:browser");
        await WindowSize.setWindowState(win, win.STATE_NORMAL);
      },
    },
    fullScreen: {
      selectors: [":root"],
      async applyConfig() {
        const win = Services.wm.getMostRecentWindow("navigator:browser");
        await WindowSize.setWindowState(win, win.STATE_FULLSCREEN);
      },
    },
  },
};
