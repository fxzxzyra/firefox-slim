"use strict";

/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { PermissionTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PermissionTestUtils.sys.mjs"
);

const baseURL = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.com"
);
const URL = baseURL + "popup_blocker2.html";
const URI = Services.io.newURI(URL);
const POPUP_URL = baseURL + "popup_blocker_a.html";
const MENU = ".permission-popup-permission-item-popup menulist";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.disable_open_during_load", true],
      ["dom.disable_open_click_delay", 0],
    ],
  });
  registerCleanupFunction(() => {
    PermissionTestUtils.remove(URI, "popup");
    PermissionTestUtils.remove(URI, "autoplay-media");
  });
});

async function withPermissionPanel(task) {
  const shown = BrowserTestUtils.waitForEvent(
    window,
    "popupshown",
    true,
    event => event.target.id == "permission-popup"
  );
  document.getElementById("identity-permission-box").click();
  const { target: panel } = await shown;
  try {
    await task(panel);
  } finally {
    panel.hidePopup();
    await BrowserTestUtils.waitForPopupEvent(panel, "hidden");
  }
}

function requestPopup(browser) {
  return SpecialPowers.spawn(browser, [], () => {
    content.document.getElementById("pop").click();
  });
}

async function blockPopup(browser) {
  await requestPopup(browser);
  await TestUtils.waitForCondition(() =>
    gBrowser.getNotificationBox().getNotificationWithValue("popup-blocked")
  );
}

async function selectPopupPermission(state) {
  await withPermissionPanel(async panel => {
    const item = panel.querySelector(`${MENU} menuitem[value="${state}"]`);
    await BrowserTestUtils.selectMenulistItem(item);
  });
  is(
    PermissionTestUtils.testPermission(URI, "popup"),
    state,
    "Stored popup permission"
  );
}

add_task(async function check_blocked_popup_indicator() {
  await BrowserTestUtils.withNewTab(URL, async browser => {
    const icon = document.querySelector(
      "#identity-permission-box .blocked-permission-icon[data-permission-id='popup']"
    );
    await withPermissionPanel(panel => {
      Assert.equal(panel.querySelector("#blocked-popup-indicator-item"), null);
    });
    Assert.ok(!icon.checkVisibility(), "No blocked popup icon initially");

    await blockPopup(browser);
    await withPermissionPanel(panel => {
      Assert.ok(
        panel.querySelector("#blocked-popup-indicator-item").checkVisibility(),
        "The panel offers to open the blocked popup"
      );
      Assert.equal(
        panel.querySelector(MENU).value,
        String(SitePermissions.UNKNOWN)
      );
    });
    Assert.ok(icon.checkVisibility(), "The blocked popup icon is visible");
  });
});

add_task(async function check_popup_showing() {
  PermissionTestUtils.add(URI, "autoplay-media", Services.perms.ALLOW_ACTION);
  await BrowserTestUtils.withNewTab(URL, async browser => {
    await blockPopup(browser);
    await withPermissionPanel(async panel => {
      const group = panel.querySelector(MENU).closest('[role="group"]');
      const link = group.querySelector("#blocked-popup-indicator-item label");
      Assert.ok(
        link?.checkVisibility(),
        "The popup action belongs to the popup permission group"
      );
      const opened = BrowserTestUtils.waitForNewTab(gBrowser, POPUP_URL, true);
      link.click();
      BrowserTestUtils.removeTab(await opened);
    });
    is(
      PermissionTestUtils.testPermission(URI, "popup"),
      SitePermissions.UNKNOWN,
      "Opening one blocked popup grants no persistent permission"
    );
    is(
      PermissionTestUtils.testPermission(URI, "autoplay-media"),
      SitePermissions.ALLOW,
      "Opening a popup leaves autoplay permission unchanged"
    );
  });
  PermissionTestUtils.remove(URI, "autoplay-media");
});

add_task(async function check_permission_state_change() {
  await BrowserTestUtils.withNewTab(URL, async browser => {
    const effectiveState = () =>
      SitePermissions.getForPrincipal(
        browser.contentPrincipal,
        "popup",
        browser
      ).state;
    Assert.equal(effectiveState(), SitePermissions.BLOCK);
    await blockPopup(browser);
    await selectPopupPermission(SitePermissions.ALLOW);
    Assert.equal(effectiveState(), SitePermissions.ALLOW);

    const opened = BrowserTestUtils.waitForNewTab(gBrowser, POPUP_URL, true);
    await requestPopup(browser);
    BrowserTestUtils.removeTab(await opened);

    await selectPopupPermission(SitePermissions.UNKNOWN);
    Assert.equal(effectiveState(), SitePermissions.BLOCK);
  });
  await BrowserTestUtils.withNewTab(URL, blockPopup);
});

// An explicit denial can be stored outside SitePermissions, which normally
// removes the permission when the default is selected.
add_task(async function check_explicit_default_permission() {
  await BrowserTestUtils.withNewTab(URL, async () => {
    for (const [permission, selected] of [
      [Services.perms.DENY_ACTION, SitePermissions.UNKNOWN],
      [Services.perms.ALLOW_ACTION, SitePermissions.ALLOW],
    ]) {
      PermissionTestUtils.add(URI, "popup", permission);
      await withPermissionPanel(panel => {
        Assert.equal(panel.querySelector(MENU).value, String(selected));
      });
    }
  });
});
