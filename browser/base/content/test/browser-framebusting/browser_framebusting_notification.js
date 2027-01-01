/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

async function openSettingsPopup(browser) {
  await triggerFramebusting(browser);
  const menu = document.getElementById("blockedPopupOptions");
  info("Waiting for notification...");
  let notification;
  await TestUtils.waitForCondition(() => {
    const notificationBox = gBrowser.getNotificationBox();
    notification = notificationBox.getNotificationWithValue("popup-blocked");
    // appendNotification adds the element to the DOM before it awaits
    // localization, so also wait for currentNotification to be set. Otherwise
    // the menu item handlers throw when removing the notification.
    return notification && notificationBox.currentNotification == notification;
  });

  const shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
  notification._buttons[0].click();
  await shown;
  return TestUtils.waitForCondition(() =>
    menu.querySelector("menuitem[redirectURISpec]")
  );
}

add_task(async function allowSite() {
  try {
    await BrowserTestUtils.withNewTab(
      FRAMEBUSTING_PARENT_URL,
      async browser => {
        await openSettingsPopup(browser);
        const redirected = waitForRedirect(browser);
        await BrowserTestUtils.activateMenuItem(
          document.getElementById("blockedPopupAllowSite")
        );
        await redirected;
        is(
          PermissionTestUtils.testPermission(FRAMEBUSTING_PARENT_URL, "popup"),
          Services.perms.ALLOW_ACTION,
          "The site can redirect on future visits"
        );
      }
    );

    await BrowserTestUtils.withNewTab(
      FRAMEBUSTING_PARENT_URL,
      async browser => {
        const redirected = waitForRedirect(browser);
        await triggerFramebusting(browser);
        await redirected;
      }
    );
  } finally {
    PermissionTestUtils.remove(FRAMEBUSTING_PARENT_URL, "popup");
  }
});

add_task(async function manageSettings() {
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    await openSettingsPopup(browser);
    const opened = BrowserTestUtils.waitForLocationChange(
      gBrowser,
      "about:preferences#permissionsData"
    );
    await BrowserTestUtils.activateMenuItem(
      document.getElementById("blockedPopupEdit")
    );
    await opened;
    BrowserTestUtils.removeTab(gBrowser.selectedTab);
  });
});

add_task(async function followRedirectOnce() {
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    const item = await openSettingsPopup(browser);
    const redirected = waitForRedirect(browser);
    await BrowserTestUtils.activateMenuItem(item);
    await redirected;
    checkNoPopupPermission();
  });
});

add_task(async function disableNotifications() {
  const pref = "privacy.popups.showBrowserMessage";
  const hadUserValue = Services.prefs.prefHasUserValue(pref);
  registerCleanupFunction(() => {
    if (hadUserValue) {
      Services.prefs.setBoolPref(pref, true);
    } else {
      Services.prefs.clearUserPref(pref);
    }
  });
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    await openSettingsPopup(browser);
    await BrowserTestUtils.activateMenuItem(
      document.getElementById("blockedPopupDontShowMessage")
    );
    is(Services.prefs.getBoolPref(pref), false);
    await TestUtils.waitForCondition(
      () =>
        !gBrowser.getNotificationBox().getNotificationWithValue("popup-blocked")
    );
  });
});
