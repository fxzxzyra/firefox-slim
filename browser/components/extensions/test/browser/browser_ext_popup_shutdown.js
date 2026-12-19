"use strict";

let getExtension = () => {
  return ExtensionTestUtils.loadExtension({
    background: async function () {
      let [tab] = await browser.tabs.query({
        active: true,
        currentWindow: true,
      });
      await browser.pageAction.show(tab.id);
      browser.test.sendMessage("pageAction ready");
    },

    manifest: {
      browser_action: {
        default_popup: "popup.html",
        browser_style: false,
      },

      page_action: {
        default_popup: "popup.html",
        browser_style: false,
      },
    },

    files: {
      "popup.html": `<!DOCTYPE html>
        <html><head><meta charset="utf-8"></head></html>`,
    },
  });
};

add_task(async function testNavbarBrowserAction() {
  info("Test navbar browserAction popup in the sidebar");

  let extension = getExtension();
  await extension.startup();
  await extension.awaitMessage("pageAction ready");

  clickBrowserAction(extension);
  let browser = await awaitExtensionPanel(extension);
  const view = window.SidebarController.extensionPopup.viewNode;

  await extension.unload();

  Assert.ok(!view.isConnected, "The sidebar popup surface is removed");
  Assert.ok(!browser.isConnected, "The extension document is destroyed");
  Assert.ok(
    !window.SidebarController.extensionPopup,
    "The sidebar releases the unloaded extension"
  );
});

add_task(async function testMenuPanelBrowserAction() {
  let extension = getExtension();
  await extension.startup();
  await extension.awaitMessage("pageAction ready");

  let widget = getBrowserActionWidget(extension);
  CustomizableUI.addWidgetToArea(widget.id, getCustomizableUIPanelID());

  clickBrowserAction(extension);
  let browser = await awaitExtensionPanel(extension);
  const view = window.SidebarController.extensionPopup.viewNode;

  await extension.unload();

  Assert.ok(!view.isConnected, "The sidebar popup surface is removed");
  Assert.ok(!browser.isConnected, "The extension document is destroyed");
  Assert.ok(
    !window.SidebarController.extensionPopup,
    "The sidebar releases the unloaded extension"
  );
});

add_task(async function testPageAction() {
  let extension = getExtension();
  await extension.startup();
  await extension.awaitMessage("pageAction ready");

  clickPageAction(extension);
  let browser = await awaitExtensionPanel(extension);
  const view = window.SidebarController.extensionPopup.viewNode;

  await extension.unload();

  Assert.ok(!view.isConnected, "The sidebar popup surface is removed");
  Assert.ok(!browser.isConnected, "The extension document is destroyed");
  Assert.ok(
    !window.SidebarController.extensionPopup,
    "The sidebar releases the unloaded extension"
  );
});
