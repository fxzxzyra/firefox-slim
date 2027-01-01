/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";
import { TestUtils } from "resource://testing-common/TestUtils.sys.mjs";

export var Preferences = {
  configurations: {
    prefsGeneral: preferencePane("paneGeneral"),
    prefsSearch: preferencePane("paneSearch"),
    prefsPrivacy: preferencePane("panePrivacy"),
    "prefsPrivacy-siteData": preferencePane("panePrivacy", {
      group: "cookiesAndSiteData2",
    }),
    "prefsPrivacy-clearSiteData": preferencePane("panePrivacy", {
      button: "clearSiteDataButton",
    }),
    "prefsConnectionSecurity-certManager": preferencePane(
      "paneConnectionSecurity",
      {
        button: "viewCertificatesButton",
      }
    ),
    "prefsConnectionSecurity-deviceManager": preferencePane(
      "paneConnectionSecurity",
      {
        button: "viewSecurityDevicesButton",
      }
    ),
    "prefsTabsBrowsing-tabsGroup": preferencePane("paneTabsBrowsing", {
      group: "tabs",
    }),
  },
};

function preferencePane(pane, { group, button } = {}) {
  return {
    selectors: ["#browser"],
    async applyConfig() {
      const { selectedBrowser } =
        Services.wm.getMostRecentWindow("navigator:browser").gBrowser;
      if (
        !["about:preferences", "about:settings"].includes(
          selectedBrowser.currentURI.specIgnoringRef
        )
      ) {
        const initialized = BrowserTestUtils.waitForEvent(
          selectedBrowser,
          "Initialized",
          true
        );
        BrowserTestUtils.startLoadingURIString(
          selectedBrowser,
          "about:preferences"
        );
        await initialized;
      }

      const win = selectedBrowser.contentWindow;
      const dialogs = win.gSubDialog;
      if (dialogs._topDialog) {
        dialogs.close();
      }
      await win.gotoPref(pane);

      if (group) {
        win.document
          .querySelector(`setting-group[groupid="${group}"]`)
          .scrollIntoView();
      } else if (button) {
        const control = await TestUtils.waitForCondition(() => {
          const element = win.document.getElementById(button);
          return element?.disabled ? null : element;
        }, `Waiting for ${button} to be enabled`);
        const opened = BrowserTestUtils.waitForEvent(
          dialogs._dialogStack,
          "dialogopen"
        );
        control.click();
        await opened;
      }
    },
  };
}
