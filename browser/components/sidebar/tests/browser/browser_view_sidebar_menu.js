/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

let win;

add_setup(async () => {
  win = await BrowserTestUtils.openNewBrowserWindow();
});

registerCleanupFunction(async () => {
  await BrowserTestUtils.closeWindow(win);
});

/**
 * Check that a sidebar extension appears in the View > Sidebar menu
 * and that its checked state is accurate
 */
add_task(async function test_sidebar_menu_extension_item() {
  const { document, SidebarController } = win;

  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();

  const menu = document.getElementById("viewSidebarMenu");
  const extMenuItem = menu.querySelector(".webextension-menuitem");

  ok(extMenuItem, "Extension sidebar menu item appears in View > Sidebar menu");
  const panelId = SidebarController.currentID;

  // Check the checked state when the extension sidebar is open
  ok(
    extMenuItem.hasAttribute("checked"),
    "Extension menu item is checked when sidebar is open"
  );

  SidebarController.hide();

  ok(
    !extMenuItem.hasAttribute("checked"),
    "Extension menu item is not checked when sidebar is closed"
  );

  const shown = BrowserTestUtils.waitForEvent(win, "SidebarShown");
  extMenuItem.doCommand();
  await shown;
  is(SidebarController.currentID, panelId, "The menu reopens the same panel");
  ok(extMenuItem.hasAttribute("checked"), "The reopened panel is checked");

  await extension.unload();
});
