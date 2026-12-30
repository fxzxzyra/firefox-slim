"use strict";

const { AppMenuNotifications } = ChromeUtils.importESModule(
  "resource://gre/modules/AppMenuNotifications.sys.mjs"
);

add_setup(function () {
  const popup = document.createXULElement("popupnotification");
  for (const [name, value] of Object.entries({
    id: "appMenu-test-notification-notification",
    popupid: "test-notification",
    buttonlabel: "Accept",
    secondarybuttonlabel: "Dismiss",
    closebuttonhidden: "true",
    dropmarkerhidden: "true",
    checkboxhidden: "true",
    hidden: "true",
  })) {
    popup.setAttribute(name, value);
  }
  PanelUI.notificationPanel.append(popup);
  registerCleanupFunction(() => popup.remove());
});

async function withNotificationTab(task) {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:blank" },
    async () => {
      try {
        await task();
      } finally {
        const hidden =
          PanelUI.notificationPanel.state == "closed"
            ? null
            : BrowserTestUtils.waitForPopupEvent(
                PanelUI.notificationPanel,
                "hidden"
              );
        AppMenuNotifications.removeNotification(/.*/);
        await hidden;
        if (["open", "showing"].includes(PanelUI.panel.state)) {
          await gCUITestUtils.hideMainMenu();
        }
      }
    }
  );
}

async function showNotification(id, mainAction, secondaryAction, options) {
  const shown = BrowserTestUtils.waitForPopupEvent(
    PanelUI.notificationPanel,
    "shown"
  );
  AppMenuNotifications.showNotification(
    id,
    mainAction,
    secondaryAction,
    options
  );
  await shown;
  const visible = [...PanelUI.notificationPanel.children].filter(
    n => !n.hidden
  );
  is(visible.length, 1, "Only one notification is visible");
  is(visible[0].notification.id, id, "The requested notification is visible");
  return visible[0];
}

async function clickNotificationButton(button) {
  const hidden = BrowserTestUtils.waitForPopupEvent(
    PanelUI.notificationPanel,
    "hidden"
  );
  button.click();
  await hidden;
}

add_task(async function testMainActionCalled() {
  await withNotificationTab(async () => {
    let calls = 0;
    const popup = await showNotification("theme-installed", {
      callback: () => calls++,
    });
    await clickNotificationButton(popup.button);
    is(calls, 1, "The primary action runs once");
    ok(
      !PanelUI.menuButton.hasAttribute("badge-status"),
      "No notification remains"
    );
  });
});

add_task(async function testSecondaryActionWorkflow() {
  await withNotificationTab(async () => {
    AppMenuNotifications.showBadgeOnlyNotification("addon-alert");
    let calls = 0;
    const popup = await showNotification(
      "theme-installed",
      { callback: () => ok(false, "Undo must not confirm the installation") },
      { callback: () => calls++ }
    );
    await clickNotificationButton(popup.secondaryButton);
    is(calls, 1, "The secondary action runs once");
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "addon-alert",
      "Undoing the theme installation restores the extension alert"
    );
  });
});

add_task(async function testMenuDismissesNotification() {
  await withNotificationTab(async () => {
    let dismissals = 0;
    await showNotification(
      "theme-installed",
      { callback: () => ok(false, "Opening the menu must not confirm") },
      null,
      {
        onDismissed() {
          dismissals++;
          AppMenuNotifications.removeNotification("theme-installed");
        },
      }
    );
    await gCUITestUtils.openMainMenu();
    await gCUITestUtils.hideMainMenu();
    is(dismissals, 1, "Opening the menu dismisses the popup once");
    ok(!AppMenuNotifications.activeNotification, "The popup was removed");
  });
});

add_task(async function testInteractionWithBadges() {
  await withNotificationTab(async () => {
    AppMenuNotifications.showBadgeOnlyNotification("addon-alert");
    let calls = 0;
    const popup = await showNotification("theme-installed", {
      callback: () => calls++,
    });
    ok(
      !PanelUI.menuButton.hasAttribute("badge-status"),
      "The popup takes priority over badges"
    );
    await clickNotificationButton(popup.button);
    is(calls, 1, "The popup action ran");
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "addon-alert",
      "Completing the popup restores the extension alert"
    );
  });
});

add_task(async function testAddingBadgeWhileDoorhangerIsShowing() {
  await withNotificationTab(async () => {
    const popup = await showNotification("theme-installed", { callback() {} });
    AppMenuNotifications.showBadgeOnlyNotification("addon-alert");
    is(
      PanelUI.notificationPanel.state,
      "open",
      "Adding a badge keeps the popup open"
    );
    ok(!popup.hidden, "The original notification stays visible");
    await clickNotificationButton(popup.button);
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "addon-alert",
      "The extension alert appears after the popup is completed"
    );
  });
});

add_task(async function testMultipleBadges() {
  await withNotificationTab(async () => {
    for (const id of ["addon-alert", "test-second-badge", "test-third-badge"]) {
      AppMenuNotifications.showBadgeOnlyNotification(id);
      is(
        PanelUI.menuButton.getAttribute("badge-status"),
        id,
        "The newest badge takes priority"
      );
    }
    AppMenuNotifications.removeNotification("test-second-badge");
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "test-third-badge",
      "Removing an older badge preserves the newest one"
    );
    AppMenuNotifications.removeNotification("test-third-badge");
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "addon-alert",
      "Removing the newest badge restores the remaining one"
    );
  });
});

add_task(async function testMultipleNonBadges() {
  await withNotificationTab(async () => {
    let firstCalls = 0;
    let secondCalls = 0;
    const firstAction = { callback: () => firstCalls++ };
    await showNotification("theme-installed", firstAction);
    AppMenuNotifications.showNotification("test-notification", {
      callback: () => secondCalls++,
    });
    const second = document.getElementById(
      "appMenu-test-notification-notification"
    );
    ok(!second.hidden, "The newest popup replaces the earlier one");
    await clickNotificationButton(second.button);
    is(secondCalls, 1, "The newer popup's own action ran");
    is(firstCalls, 0, "The earlier action did not run");
    is(
      PanelUI.menuButton.getAttribute("badge-status"),
      "theme-installed",
      "The earlier notification remains dismissed"
    );
    const first = await showNotification("theme-installed", firstAction);
    await clickNotificationButton(first.button);
    is(firstCalls, 1, "Reissuing the earlier notification restores its action");
    ok(
      !PanelUI.menuButton.hasAttribute("badge-status"),
      "All notifications are complete"
    );
  });
});
