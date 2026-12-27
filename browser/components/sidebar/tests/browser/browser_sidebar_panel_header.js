/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_close_panel() {
  const win = await BrowserTestUtils.openNewBrowserWindow();
  const { document } = win;
  const sidebar = document.querySelector("sidebar-main");
  ok(sidebar, "Sidebar is shown.");
  await sidebar.updateComplete;
  await SidebarTestUtils.showPanel(win, "viewCustomizeSidebar");
  const sidebarPanelHeader = win.SidebarController.panelHeader;
  let closeButton = sidebarPanelHeader.closeButton;
  closeButton.click();
  await win.SidebarController.waitUntilStable();
  ok(!win.SidebarController.isOpen, "The sidebar panel is closed");
  ok(
    BrowserTestUtils.isHidden(document.getElementById("sidebar-box")),
    "The closed panel is hidden"
  );

  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_panel_heading_updates_with_locale() {
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    await SidebarTestUtils.showPanel(win, "viewCustomizeSidebar");
    const controller = win.SidebarController;
    const header = controller.panelHeader;
    await win.document.l10n.translateElements([header]);
    await header.updateComplete;
    const [message] = await win.document.l10n.formatMessages([
      { id: "sidebar-menu-customize-label" },
    ]);
    const heading = message.attributes.find(
      attr => attr.name === "label"
    ).value;
    Assert.equal(header.heading, heading, "The title uses the Fluent label");
    const windowId =
      controller.browser.browsingContext.currentWindowGlobal.innerWindowId;

    const pseudo =
      Services.prefs.getStringPref("intl.l10n.pseudo", "") === "accented"
        ? ""
        : "accented";
    await SpecialPowers.pushPrefEnv({
      set: [["intl.l10n.pseudo", pseudo]],
    });
    try {
      await TestUtils.waitForCondition(
        () => header.heading && header.heading !== heading,
        "The title updates automatically when localization changes"
      );
      Assert.equal(controller.currentID, "viewCustomizeSidebar");
      Assert.equal(
        controller.browser.browsingContext.currentWindowGlobal.innerWindowId,
        windowId,
        "Updating the title preserves the panel document"
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }
    await TestUtils.waitForCondition(
      () => header.heading === heading,
      "The title follows the restored localization"
    );
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
