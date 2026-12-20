/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { AppMenuNotifications } = ChromeUtils.importESModule(
  "resource://gre/modules/AppMenuNotifications.sys.mjs"
);

add_task(async function testModals() {
  is(
    PanelUI.notificationPanel.state,
    "closed",
    "theme-installed doorhanger is closed."
  );
  let mainActionCalled = false;
  let mainAction = {
    callback: () => {
      mainActionCalled = true;
    },
  };
  AppMenuNotifications.showNotification("theme-installed", mainAction);

  isnot(
    PanelUI.notificationPanel.state,
    "closed",
    "theme-installed doorhanger is showing."
  );
  let notifications = [...PanelUI.notificationPanel.children].filter(
    n => !n.hidden
  );
  is(
    notifications.length,
    1,
    "PanelUI doorhanger is only displaying one notification."
  );
  let doorhanger = notifications[0];
  is(
    doorhanger.id,
    "appMenu-theme-installed-notification",
    "PanelUI is displaying the theme-installed notification."
  );

  let popuphiddenPromise = BrowserTestUtils.waitForEvent(
    PanelUI.notificationPanel,
    "popuphidden"
  );

  let dialogPromise = BrowserTestUtils.promiseAlertDialogOpen("accept");
  Services.prompt.asyncAlert(
    window.browsingContext,
    Services.prompt.MODAL_TYPE_INTERNAL_WINDOW,
    "Test alert",
    "Test alert description"
  );
  await popuphiddenPromise;
  is(
    PanelUI.notificationPanel.state,
    "closed",
    "theme-installed doorhanger is closed."
  );

  let popupshownPromise = BrowserTestUtils.waitForEvent(
    PanelUI.notificationPanel,
    "popupshown"
  );

  await dialogPromise;
  await popupshownPromise;
  isnot(
    PanelUI.notificationPanel.state,
    "closed",
    "theme-installed doorhanger is showing."
  );

  doorhanger.button.click();
  ok(mainActionCalled, "Main action callback was called");
  is(
    PanelUI.notificationPanel.state,
    "closed",
    "theme-installed doorhanger is closed."
  );
});
