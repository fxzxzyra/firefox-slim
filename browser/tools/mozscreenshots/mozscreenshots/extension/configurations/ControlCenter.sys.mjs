/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";
import { NetUtil } from "resource://gre/modules/NetUtil.sys.mjs";
import { SitePermissions } from "resource:///modules/SitePermissions.sys.mjs";
import { TestRunner } from "resource://mozscreenshots/TestRunner.sys.mjs";
import { UrlClassifierTestUtils } from "resource://testing-common/UrlClassifierTestUtils.sys.mjs";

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
    about: capture("about:policies"),
    localFile: capture(localFileURL, {
      // Exclude the changing file path in the address bar.
      selectors: ["#trustpanel-popup-connection"],
    }),
    http: capture(HTTP_PAGE),
    httpSubView: capture(HTTP_PAGE, { expand: true }),
    https: capture(HTTPS_PAGE),
    httpsSubView: capture(HTTPS_PAGE, { expand: true }),
    singlePermission: capture(PERMISSIONS_PAGE, { permissions: "camera" }),
    allPermissions: capture(PERMISSIONS_PAGE, { permissions: "all" }),
    mixed: capture(MIXED_CONTENT_URL),
    mixedSubView: capture(MIXED_CONTENT_URL, { expand: true }),
    mixedPassive: capture(MIXED_PASSIVE_CONTENT_URL),
    mixedPassiveSubView: capture(MIXED_PASSIVE_CONTENT_URL, { expand: true }),
    mixedActive: capture(MIXED_ACTIVE_CONTENT_URL),
    mixedActiveSubView: capture(MIXED_ACTIVE_CONTENT_URL, { expand: true }),
    trackingProtectionNoElements: capture(HTTP_PAGE, { tracking: true }),
    trackingProtectionEnabled: capture(TRACKING_PAGE, { tracking: true }),
    trackingProtectionDisabled: capture(TRACKING_PAGE, { tracking: false }),
  },
};

function localFileURL() {
  const channel = NetUtil.newChannel({
    uri: "resource://mozscreenshots/lib/mozscreenshots.html",
    loadUsingSystemPrincipal: true,
  }).QueryInterface(Ci.nsIFileChannel);
  return Services.io.newFileURI(channel.file).spec;
}

let trackersInstalled = false;

async function prepareTracking(specialPowers, enabled) {
  if (!trackersInstalled) {
    await specialPowers.pushPrefEnv({
      set: [["privacy.trackingprotection.enabled", true]],
    });
    TestRunner.mochitestScope.registerCleanupFunction(async () => {
      trackersInstalled = false;
      await UrlClassifierTestUtils.cleanupTestTrackers();
    });
    await UrlClassifierTestUtils.addTestTrackers();
    trackersInstalled = true;
  }
  // The allow list uses an HTTPS principal even for HTTP pages.
  await specialPowers.pushPermissions([
    {
      context: "https://tracking.example.org",
      type: "trackingprotection",
      allow: true,
      remove: enabled,
    },
  ]);
}

function capture(page, { expand, permissions, tracking, selectors } = {}) {
  const panelId = permissions ? "permission-popup" : "trustpanel-popup";
  return {
    selectors: selectors ?? ["#" + panelId, "#urlbar .urlbar-input-container"],
    async applyConfig() {
      const win = Services.wm.getMostRecentWindow("navigator:browser");
      const { document, gBrowser, SpecialPowers } = win;
      for (const id of ["permission-popup", "trustpanel-popup"]) {
        const popup = document.getElementById(id);
        if (popup && popup.state != "closed") {
          const hidden = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
          popup.hidePopup();
          await hidden;
        }
      }

      if (permissions) {
        await SpecialPowers.pushPermissions(
          SitePermissions.listPermissions().map((type, index) => ({
            context: PERMISSIONS_PAGE,
            type,
            allow: permissions != "all" || index % 2 == 0,
            remove: permissions != "all" && type != permissions,
          }))
        );
      }
      if (tracking !== undefined) {
        await prepareTracking(SpecialPowers, tracking);
      }

      const browser = gBrowser.selectedBrowser;
      const url = typeof page == "function" ? page() : page;
      const loaded = BrowserTestUtils.browserLoaded(browser, { wantLoad: url });
      BrowserTestUtils.startLoadingURIString(browser, url);
      await loaded;

      const shown = BrowserTestUtils.waitForEvent(
        win,
        "popupshown",
        true,
        event => event.target.id == panelId
      );
      if (permissions) {
        win.gPermissionPanel.openPopup();
      } else {
        await win.gTrustPanelHandler.showPopup();
      }
      await shown;
      if (expand) {
        const view = document.getElementById(
          "trustpanel-securityInformationView"
        );
        const ready = BrowserTestUtils.waitForEvent(view, "ViewShown");
        document.getElementById("trustpanel-popup-connection").click();
        await ready;
      }
    },
  };
}
