/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// Schedule reset to the initial sidebar state after the test.
SidebarTestUtils.restoreStateAtCleanup(window);

registerCleanupFunction(async function () {
  await resetCustomization();
});

var showSidebar = async function (win = window) {
  let button = win.document.getElementById("sidebar-button");
  let sidebarFocusedPromise = BrowserTestUtils.waitForEvent(
    win.document,
    "SidebarFocused"
  );
  EventUtils.synthesizeMouseAtCenter(button, {}, win);
  await sidebarFocusedPromise;
  ok(win.SidebarController.isOpen, "Sidebar is opened");
  ok(button.hasAttribute("checked"), "Toolbar button is checked");
};

var hideSidebar = async function (win = window) {
  let button = win.document.getElementById("sidebar-button");
  let box = win.document.getElementById("sidebar-box");

  EventUtils.synthesizeMouseAtCenter(button, {}, win);
  await BrowserTestUtils.waitForMutationCondition(
    box,
    { attributes: true, attributeFilter: ["hidden"] },
    () => box.hidden
  );
  ok(!win.SidebarController.isOpen, "Sidebar is closed");
  ok(!button.hasAttribute("checked"), "Toolbar button isn't checked");
};

add_task(
  async function test_toolbar_widget_remembers_extension_panel_across_windows() {
    await SpecialPowers.pushPrefEnv({
      set: [
        ["sidebar.visibility", "hide-launcher"],
        ["sidebar.verticalTabs", false],
        ["sidebar.animation.enabled", false],
      ],
    });
    const extension = ExtensionTestUtils.loadExtension({
      useAddonManager: "temporary",
      manifest: {
        sidebar_action: { default_panel: "panel.html", open_at_install: false },
      },
      files: {
        "panel.html": "<!doctype html><title>Widget sidebar fixture</title>",
      },
    });
    let otherWindow;
    try {
      await extension.startup();
      await SidebarTestUtils.waitForInitialized(window);
      await SidebarTestUtils.waitForTabstripOrientation(window, "horizontal");
      CustomizableUI.addWidgetToArea(
        "sidebar-button",
        CustomizableUI.AREA_NAVBAR
      );
      const panel = SidebarController.getExtensions().find(
        item => item.extensionId === extension.id
      ).view;
      await SidebarController.show(panel);
      await SidebarController.waitUntilStable();
      await hideSidebar();
      await showSidebar();
      Assert.equal(
        SidebarController.currentID,
        panel,
        "The toolbar widget reopens the selected extension panel"
      );
      otherWindow = await BrowserTestUtils.openNewBrowserWindow();
      await SidebarTestUtils.waitForInitialized(otherWindow);
      await TestUtils.waitForCondition(() =>
        otherWindow.SidebarController.sidebars.has(panel)
      );
      await otherWindow.SidebarController.waitUntilStable();
      Assert.equal(
        otherWindow.SidebarController.currentID,
        panel,
        "The extension panel is adopted by another normal window"
      );
      await hideSidebar(otherWindow);
      await showSidebar(otherWindow);
      Assert.equal(
        otherWindow.SidebarController.currentID,
        panel,
        "The other window's toolbar widget retains its extension panel"
      );
    } finally {
      if (otherWindow) {
        await BrowserTestUtils.closeWindow(otherWindow);
      }
      await SidebarController.hide({ dismissPanel: true });
      await extension.unload();
      await SpecialPowers.popPrefEnv();
    }
  }
);
