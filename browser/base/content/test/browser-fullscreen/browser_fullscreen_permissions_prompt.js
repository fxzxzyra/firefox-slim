/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

SimpleTest.requestCompleteLog();

async function requestNotificationPermission(browser) {
  return SpecialPowers.spawn(browser, [], () => {
    return content.Notification.requestPermission();
  });
}

async function requestCameraPermission(browser) {
  return SpecialPowers.spawn(browser, [], () =>
    content.navigator.mediaDevices
      .getUserMedia({ video: true, fake: true })
      .then(
        () => true,
        () => false
      )
  );
}

add_task(async function test_fullscreen_closes_permissionui_prompt() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.webnotifications.requireuserinteraction", false],
      ["permissions.fullscreen.allowed", false],
    ],
  });

  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.com"
  );
  let browser = tab.linkedBrowser;

  let popupShown, requestResult, popupHidden;

  popupShown = BrowserTestUtils.waitForEvent(
    window.PopupNotifications.panel,
    "popupshown"
  );

  info("Requesting notification permission");
  requestResult = requestNotificationPermission(browser);
  await popupShown;

  info("Entering DOM full-screen");
  popupHidden = BrowserTestUtils.waitForEvent(
    window.PopupNotifications.panel,
    "popuphidden"
  );

  await DOMFullscreenTestUtils.changeFullscreen(browser, true);

  await popupHidden;

  is(
    await requestResult,
    "default",
    "Expect permission request to be cancelled"
  );

  await DOMFullscreenTestUtils.changeFullscreen(browser, false);

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_fullscreen_closes_webrtc_permission_prompt() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["media.navigator.permission.fake", true],
      ["media.navigator.permission.force", true],
      ["permissions.fullscreen.allowed", false],
    ],
  });

  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.com"
  );
  let browser = tab.linkedBrowser;
  let popupShown, requestResult, popupHidden;

  popupShown = BrowserTestUtils.waitForEvent(
    window.PopupNotifications.panel,
    "popupshown"
  );

  info("Requesting camera permission");
  requestResult = requestCameraPermission(browser);

  await popupShown;

  info("Entering DOM full-screen");
  popupHidden = BrowserTestUtils.waitForEvent(
    window.PopupNotifications.panel,
    "popuphidden"
  );
  await DOMFullscreenTestUtils.changeFullscreen(browser, true);

  await popupHidden;

  is(
    await requestResult,
    false,
    "Expect webrtc permission request to be cancelled"
  );

  await DOMFullscreenTestUtils.changeFullscreen(browser, false);

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_permission_prompt_closes_fullscreen() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.webnotifications.requireuserinteraction", false],
      ["permissions.fullscreen.allowed", false],
    ],
  });

  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.com"
  );
  let browser = tab.linkedBrowser;
  info("Entering DOM full-screen");
  await DOMFullscreenTestUtils.changeFullscreen(browser, true);

  let popupShown = BrowserTestUtils.waitForEvent(
    window.PopupNotifications.panel,
    "popupshown"
  );
  let fullScreenExit = DOMFullscreenTestUtils.waitForFullScreenState(
    browser,
    false
  );

  info("Requesting notification permission");
  requestNotificationPermission(browser).catch(() => {});
  await popupShown;

  info("Waiting for full-screen exit");
  await fullScreenExit;

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});

function triggerMainCommand(popup) {
  let notifications = popup.childNodes;
  ok(!!notifications.length, "at least one notification displayed");
  let notification = notifications[0];
  info("Triggering main command for notification " + notification.id);
  EventUtils.synthesizeMouseAtCenter(notification.button, {});
}

async function checkPermissionDelay(reducedMotion) {
  const delay = 5000;
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.webnotifications.requireuserinteraction", false],
      ["permissions.fullscreen.allowed", false],
      ["security.notification_enable_delay", delay],
      ["ui.prefersReducedMotion", Number(reducedMotion)],
    ],
  });

  try {
    await BrowserTestUtils.withNewTab("https://example.com", async browser => {
      await TestUtils.waitForCondition(
        () =>
          window.matchMedia("(prefers-reduced-motion: reduce)").matches ==
          reducedMotion
      );
      let transitionStarted = false;
      let onTransition = () => {
        transitionStarted = true;
      };
      let principal = browser.contentPrincipal;
      Services.obs.addObserver(onTransition, "fullscreen-transition-start");
      try {
        await DOMFullscreenTestUtils.changeFullscreen(browser, true);
        let panel = PopupNotifications.panel;
        let shown = BrowserTestUtils.waitForPopupEvent(panel, "shown");
        let exited = DOMFullscreenTestUtils.waitForFullScreenState(browser, false);
        let result = requestNotificationPermission(browser);
        await Promise.all([shown, exited]);

        let notification = PopupNotifications.getNotification(
          "web-notifications",
          browser
        );
        ok(notification, "The permission notification is shown");
        if (reducedMotion) {
          ok(!transitionStarted, "Reduced motion suppresses fullscreen fades");
          Assert.lessOrEqual(
            notification.timeShown,
            ChromeUtils.now(),
            "Without a fade the normal security delay applies"
          );
        } else {
          // Linux can skip the fade. Start a transition after the ordinary delay.
          notification.timeShown = ChromeUtils.now() - delay - 500;
          Services.obs.notifyObservers(null, "fullscreen-transition-start");
          notification.timeShown -= delay;
        }

        triggerMainCommand(panel);
        ok(
          PopupNotifications.isPanelOpen && !notification.dismissed,
          "The security delay blocks the permission button"
        );
        is(
          PopupNotifications.getNotification("web-notifications", browser),
          notification,
          "The permission request remains pending during the security delay"
        );

        notification.timeShown = ChromeUtils.now() - delay - 500;
        let hidden = BrowserTestUtils.waitForPopupEvent(panel, "hidden");
        triggerMainCommand(panel);
        await hidden;
        is(await result, "granted", "The button works after the delay");
      } finally {
        Services.obs.removeObserver(onTransition, "fullscreen-transition-start");
        Services.perms.removeFromPrincipal(principal, "desktop-notification");
      }
    });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
}

add_task(
  async function test_permission_prompt_closes_fullscreen_and_extends_security_delay() {
    await checkPermissionDelay(false);
  }
);

add_task(
  async function test_permission_prompt_security_delay_with_reduced_motion() {
    await checkPermissionDelay(true);
  }
);
