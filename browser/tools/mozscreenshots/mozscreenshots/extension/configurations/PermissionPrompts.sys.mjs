/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

// Various parts here are run in the content process.
/* global content */

import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";
import { TestUtils } from "resource://testing-common/TestUtils.sys.mjs";

const TEST_URL =
  "https://test1.example.com/browser/browser/tools/mozscreenshots/mozscreenshots/extension/mozscreenshots/browser/resources/lib/permissionPrompts.html";
let lastTab = null;

export var PermissionPrompts = {
  init() {
    Services.prefs.setBoolPref("media.navigator.permission.fake", true);
    Services.prefs.setBoolPref("extensions.install.requireBuiltInCerts", false);
  },

  configurations: {
    shareDevices: permissionPrompt("#webRTC-shareDevices"),
    shareMicrophone: permissionPrompt("#webRTC-shareMicrophone"),
    shareVideoAndMicrophone: permissionPrompt("#webRTC-shareDevices2"),
    shareScreen: permissionPrompt("#webRTC-shareScreen"),
    geo: permissionPrompt("#geo"),
    persistentStorage: permissionPrompt("#persistent-storage"),
    notifications: permissionPrompt("#web-notifications"),
    addons: permissionPrompt("#addons", { requireWhitelist: true }),
    addonsNoWhitelist: permissionPrompt("#addons", { requireWhitelist: false }),
  },
};

function permissionPrompt(selector, { requireWhitelist } = {}) {
  return {
    selectors: [
      "#notification-popup",
      "#trust-icon-container",
      "#notification-popup-box",
    ],
    async applyConfig() {
      if (lastTab) {
        BrowserTestUtils.removeTab(lastTab);
        lastTab = null;
      }
      if (requireWhitelist !== undefined) {
        Services.prefs.setBoolPref(
          "xpinstall.whitelist.required",
          requireWhitelist
        );
      }

      const win = Services.wm.getMostRecentWindow("navigator:browser");
      lastTab = await BrowserTestUtils.openNewForegroundTab(
        win.gBrowser,
        TEST_URL
      );
      const panel = win.PopupNotifications.panel;
      const shown = BrowserTestUtils.waitForEvent(panel, "popupshown");
      await lastTab.documentGlobal.SpecialPowers.spawn(
        lastTab.linkedBrowser,
        [selector],
        target =>
          EventUtils.synthesizeClick(content.document.querySelector(target))
      );
      await shown;

      if (requireWhitelist === false) {
        // The progress notification can open the panel before confirmation.
        await TestUtils.waitForCondition(
          () =>
            panel.state === "open" &&
            panel.querySelector(
              "#addon-webext-permissions-notification:not([hidden])"
            ),
          "Waiting for add-on install confirmation"
        );
      }
    },
  };
}
