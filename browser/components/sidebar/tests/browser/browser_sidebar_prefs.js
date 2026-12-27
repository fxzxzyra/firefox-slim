/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(setupSidebarTestPanels);

add_task(async function test_layout_and_locale_preserve_extension_document() {
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    await SidebarTestUtils.showPanel(win, SIDEBAR_TEST_PANELS.first);
    const controller = win.SidebarController;
    const sidebarMain = controller.sidebarMain;
    const panel = await TestUtils.waitForCondition(() => {
      const browser = controller.browser.contentDocument?.getElementById(
        "webext-panels-browser"
      );
      return (
        browser?.browsingContext.currentWindowGlobal?.documentURI?.scheme ===
          "moz-extension" && browser
      );
    });
    const windowId = panel.browsingContext.currentWindowGlobal.innerWindowId;
    for (const vertical of [true, false]) {
      await SpecialPowers.pushPrefEnv({
        set: [[VERTICAL_TABS_PREF, vertical]],
      });
      try {
        await SidebarTestUtils.waitForTabstripOrientation(
          win,
          vertical ? "vertical" : "horizontal"
        );
        await controller.waitUntilStable();
        Assert.ok(
          controller.isOpen,
          "Changing tab layout preserves the open panel"
        );
        Assert.equal(
          controller.currentID,
          SIDEBAR_TEST_PANELS.first,
          "Changing layout preserves panel selection"
        );
        Assert.equal(
          controller.sidebarMain,
          sidebarMain,
          "Changing layout preserves the launcher element"
        );
        Assert.equal(
          panel.browsingContext.currentWindowGlobal.innerWindowId,
          windowId,
          "Changing layout preserves the extension document and its state"
        );
      } finally {
        await SpecialPowers.popPrefEnv();
      }
    }

    controller.browser.focus();
    await TestUtils.waitForCondition(
      () => win.document.activeElement === controller.browser,
      "The extension panel browser is focused"
    );
    Services.obs.notifyObservers(null, "intl:app-locales-changed");
    await sidebarMain.updateComplete;
    Assert.equal(
      controller.currentID,
      SIDEBAR_TEST_PANELS.first,
      "A locale change preserves the selected extension panel"
    );
    Assert.equal(
      controller.browser.contentDocument.getElementById(
        "webext-panels-browser"
      ),
      panel,
      "A locale change preserves the extension browser"
    );
    Assert.equal(
      panel.browsingContext.currentWindowGlobal?.innerWindowId,
      windowId,
      "A locale change preserves the extension document and its state"
    );
    Assert.equal(
      win.document.activeElement,
      controller.browser,
      "A locale change preserves focus in the extension panel"
    );
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function test_visibility_normalization_preserves_valid_value() {
  const { SidebarManager } = SidebarController;

  info("A visibility already valid for vertical tabs is preserved.");
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.verticalTabs", true],
      ["sidebar.visibility", "hide-sidebar"],
    ],
  });
  // Simulates a (possibly spurious) re-run of the vertical-tabs normalization,
  // which must not clobber an explicit, orientation-valid choice.
  SidebarManager.handleVerticalTabsPrefChange(true);
  is(
    Services.prefs.getStringPref("sidebar.visibility"),
    "hide-sidebar",
    "Valid vertical visibility is preserved."
  );
  await SpecialPowers.popPrefEnv();

  info("A visibility invalid for the orientation is reset to its default.");
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.verticalTabs", true],
      // hide-on-close is a horizontal-only value.
      ["sidebar.visibility", "hide-on-close"],
    ],
  });
  SidebarManager.handleVerticalTabsPrefChange(true);
  is(
    Services.prefs.getStringPref("sidebar.visibility"),
    "always-show",
    "Visibility invalid for vertical tabs is reset to the vertical default."
  );
  await SpecialPowers.popPrefEnv();

  info("A visibility already valid for horizontal tabs is preserved.");
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.verticalTabs", false],
      ["sidebar.visibility", "hide-launcher"],
    ],
  });
  SidebarManager.handleVerticalTabsPrefChange(false);
  is(
    Services.prefs.getStringPref("sidebar.visibility"),
    "hide-launcher",
    "Valid horizontal visibility is preserved."
  );
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_extension_pinning_persists_across_windows() {
  await SpecialPowers.pushPrefEnv({
    set: [["sidebar.extensions.unpinned", ""]],
  });
  const win = await BrowserTestUtils.openNewBrowserWindow();
  let otherWin;
  try {
    await SidebarTestUtils.ensureLauncherVisible(win);
    await SidebarTestUtils.showPanel(win, "viewCustomizeSidebar");
    const customize =
      win.SidebarController.browser.contentDocument.querySelector(
        "sidebar-customize"
      );
    await customize.updateComplete;
    const input = [...customize.extensionInputs].find(
      element => element.id === SIDEBAR_TEST_PANELS.first
    );
    Assert.ok(input.checked, "An installed extension starts pinned");
    input.click();
    await TestUtils.waitForCondition(
      () =>
        Services.prefs
          .getStringPref("sidebar.extensions.unpinned")
          .split(",")
          .includes(SIDEBAR_TEST_EXTENSION_IDS.first),
      "Unpinning updates the saved selection"
    );
    otherWin = await BrowserTestUtils.openNewBrowserWindow();
    await SidebarTestUtils.ensureLauncherVisible(otherWin);
    await SidebarTestUtils.showPanel(otherWin, "viewCustomizeSidebar");
    const restored =
      otherWin.SidebarController.browser.contentDocument.querySelector(
        "sidebar-customize"
      );
    await restored.updateComplete;
    const restoredInput = [...restored.extensionInputs].find(
      element => element.id === SIDEBAR_TEST_PANELS.first
    );
    Assert.ok(
      !restoredInput.checked,
      "A new window restores the unpinned extension"
    );
    Assert.ok(
      [...restored.extensionInputs].find(
        element => element.id === SIDEBAR_TEST_PANELS.second
      ).checked,
      "Unpinning one extension preserves the others"
    );
  } finally {
    if (otherWin) {
      await BrowserTestUtils.closeWindow(otherWin);
    }
    await BrowserTestUtils.closeWindow(win);
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_extension_pin_pref_updates_launcher() {
  await SidebarTestUtils.ensureLauncherVisible(window);
  const sidebar = SidebarController.sidebarMain;

  await SpecialPowers.pushPrefEnv({
    set: [["sidebar.extensions.unpinned", ""]],
  });
  try {
    await TestUtils.waitForCondition(
      () => sidebar.extensionButtons.length === 3
    );
    await SpecialPowers.pushPrefEnv({
      set: [
        [
          "sidebar.extensions.unpinned",
          [
            SIDEBAR_TEST_EXTENSION_IDS.first,
            SIDEBAR_TEST_EXTENSION_IDS.third,
          ].join(","),
        ],
      ],
    });
    try {
      await TestUtils.waitForCondition(
        () => sidebar.extensionButtons.length === 1
      );
      Assert.equal(
        sidebar.extensionButtons[0].getAttribute("view"),
        SIDEBAR_TEST_PANELS.second,
        "The launcher shows the selected extension"
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }
    await TestUtils.waitForCondition(
      () => sidebar.extensionButtons.length === 3
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
