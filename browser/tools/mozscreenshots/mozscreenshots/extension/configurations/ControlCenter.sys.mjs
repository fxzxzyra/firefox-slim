/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";
import { ContentBlockingAllowList } from "resource://gre/modules/ContentBlockingAllowList.sys.mjs";
import { UrlClassifierTestUtils } from "resource://testing-common/UrlClassifierTestUtils.sys.mjs";

import { SitePermissions } from "resource:///modules/SitePermissions.sys.mjs";

import { NetUtil } from "resource://gre/modules/NetUtil.sys.mjs";

const PANEL_SELECTORS = [
  "#trustpanel-popup",
  "#urlbar .urlbar-input-container",
];

const RESOURCE_PATH =
  "browser/browser/tools/mozscreenshots/mozscreenshots/extension/mozscreenshots/browser/resources/lib/controlCenter";
const HTTP_PAGE = "http://example.com/";
const HTTPS_PAGE = "https://example.com/";
const PERMISSIONS_PAGE = "https://test1.example.com/";
const MIXED_CONTENT_URL = `https://example.com/${RESOURCE_PATH}/mixed.html`;
const MIXED_ACTIVE_CONTENT_URL = `https://example.com/${RESOURCE_PATH}/mixed_active.html`;
const MIXED_PASSIVE_CONTENT_URL = `https://example.com/${RESOURCE_PATH}/mixed_passive.html`;
const TRACKING_PAGE = `http://tracking.example.org/${RESOURCE_PATH}/tracking.html`;

export var ControlCenter = {
  configurations: {
    about: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage("about:policies");
        await openTrustPanel();
      },
    },

    localFile: {
      // This selector is different so we can exclude the changing file: path
      selectors: ["#trustpanel-popup-connection"],
      async applyConfig() {
        let channel = NetUtil.newChannel({
          uri: "resource://mozscreenshots/lib/mozscreenshots.html",
          loadUsingSystemPrincipal: true,
        });
        channel = channel.QueryInterface(Ci.nsIFileChannel);
        let browserWindow =
          Services.wm.getMostRecentWindow("navigator:browser");
        let gBrowser = browserWindow.gBrowser;
        BrowserTestUtils.startLoadingURIString(
          gBrowser.selectedBrowser,
          channel.file.path
        );
        await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
        await openTrustPanel();
      },
    },

    http: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(HTTP_PAGE);
        await openTrustPanel();
      },
    },

    httpSubView: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(HTTP_PAGE);
        await openTrustPanel(true);
      },
    },

    https: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(HTTPS_PAGE);
        await openTrustPanel();
      },
    },

    httpsSubView: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(HTTPS_PAGE);
        await openTrustPanel(true);
      },
    },

    singlePermission: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        let principal =
          Services.scriptSecurityManager.createContentPrincipalFromOrigin(
            PERMISSIONS_PAGE
          );
        SitePermissions.setForPrincipal(
          principal,
          "camera",
          SitePermissions.ALLOW
        );

        await loadPage(PERMISSIONS_PAGE);
        await openTrustPanel();
      },
    },

    allPermissions: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        // TODO: (Bug 1330601) Rewrite this to consider temporary (TAB) permission states.
        // There are 2 possible non-default permission states, so we alternate between them.
        let states = [SitePermissions.ALLOW, SitePermissions.BLOCK];
        let principal =
          Services.scriptSecurityManager.createContentPrincipalFromOrigin(
            PERMISSIONS_PAGE
          );
        SitePermissions.listPermissions().forEach(function (permission, index) {
          SitePermissions.setForPrincipal(
            principal,
            permission,
            states[index % 2]
          );
        });

        await loadPage(PERMISSIONS_PAGE);
        await openTrustPanel();
      },
    },

    mixed: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_CONTENT_URL);
        await openTrustPanel();
      },
    },

    mixedSubView: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_CONTENT_URL);
        await openTrustPanel(true);
      },
    },

    mixedPassive: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_PASSIVE_CONTENT_URL);
        await openTrustPanel();
      },
    },

    mixedPassiveSubView: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_PASSIVE_CONTENT_URL);
        await openTrustPanel(true);
      },
    },

    mixedActive: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_ACTIVE_CONTENT_URL);
        await openTrustPanel();
      },
    },

    mixedActiveSubView: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        await loadPage(MIXED_ACTIVE_CONTENT_URL);
        await openTrustPanel(true);
      },
    },

    trackingProtectionNoElements: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        Services.prefs.setBoolPref("privacy.trackingprotection.enabled", true);

        await loadPage(HTTP_PAGE);
        await openTrustPanel();
      },
    },

    trackingProtectionEnabled: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        Services.prefs.setBoolPref("privacy.trackingprotection.enabled", true);
        await UrlClassifierTestUtils.addTestTrackers();

        await loadPage(TRACKING_PAGE);
        await openTrustPanel();
      },
    },

    trackingProtectionDisabled: {
      selectors: PANEL_SELECTORS,
      async applyConfig() {
        let browserWindow =
          Services.wm.getMostRecentWindow("navigator:browser");
        let gBrowser = browserWindow.gBrowser;
        Services.prefs.setBoolPref("privacy.trackingprotection.enabled", true);
        await UrlClassifierTestUtils.addTestTrackers();

        await loadPage(TRACKING_PAGE);

        // unblock the page
        let loaded = BrowserTestUtils.browserLoaded(
          gBrowser.selectedBrowser,
          false,
          TRACKING_PAGE
        );
        ContentBlockingAllowList.add(gBrowser.selectedBrowser);
        browserWindow.BrowserCommands.reload();
        await loaded;
        await openTrustPanel();
      },
    },
  },
};

async function loadPage(url) {
  let browserWindow = Services.wm.getMostRecentWindow("navigator:browser");
  let gBrowser = browserWindow.gBrowser;
  BrowserTestUtils.startLoadingURIString(gBrowser.selectedBrowser, url);
  await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser, false, url);
}

async function openTrustPanel(expand = false) {
  const win = Services.wm.getMostRecentWindow("navigator:browser");
  const { document } = win;
  const popup = document.getElementById("trustpanel-popup");
  if (popup && popup.state != "closed") {
    const hidden = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
    popup.hidePopup();
    await hidden;
  }
  const shown = BrowserTestUtils.waitForEvent(
    win,
    "popupshown",
    true,
    event => event.target.id == "trustpanel-popup"
  );
  await win.gTrustPanelHandler.showPopup();
  await shown;
  if (expand) {
    const view = document.getElementById("trustpanel-securityInformationView");
    const ready = BrowserTestUtils.waitForEvent(view, "ViewShown");
    document.getElementById("trustpanel-popup-connection").click();
    await ready;
  }
}
