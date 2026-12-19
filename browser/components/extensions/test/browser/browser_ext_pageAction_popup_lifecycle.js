"use strict";

add_task(async function test_page_action_rejected_host_and_recovery() {
  const extension = ExtensionTestUtils.loadExtension({
    manifest: { page_action: { default_popup: "popup.html" } },
    files: { "popup.html": "<!doctype html><title>Page action</title>" },
  });
  await extension.startup();
  const action = Management.global.pageActionFor(
    WebExtensionPolicy.getByID(extension.id).extension
  );
  try {
    const popupWindow = await BrowserTestUtils.openNewBrowserWindow({
      features: "toolbar=no",
    });
    try {
      Assert.ok(
        popupWindow.SidebarController.inSingleTabWindow,
        "The popup browser window has no sidebar host"
      );
      action.action.setProperty(
        popupWindow.gBrowser.selectedTab,
        "enabled",
        true
      );
      await Assert.rejects(
        action.handleClick(popupWindow, { button: 0, modifiers: [] }),
        /Extension popups require a normal browser window/,
        "The caller receives the unavailable host error"
      );
      Assert.ok(!popupWindow.SidebarController.extensionPopup);
      Assert.equal(
        popupWindow.document.querySelectorAll(
          '[webextension-view-type="popup"]'
        ).length,
        0,
        "A rejected open does not leave a popup browser behind"
      );
    } finally {
      await BrowserTestUtils.closeWindow(popupWindow);
    }
    await BrowserTestUtils.withNewTab("https://example.com/", async () => {
      action.action.setProperty(gBrowser.selectedTab, "enabled", true);
      const shown = awaitExtensionPanel(extension);
      await clickPageAction(extension);
      const browser = await shown;
      Assert.equal(
        SidebarController.extensionPopup.browser,
        browser,
        "A subsequent activation opens in a normal browser window"
      );
      await closePageAction(extension);
      Assert.ok(!browser.isConnected, "Closing destroys the document");
    });
  } finally {
    await extension.unload();
  }
});
