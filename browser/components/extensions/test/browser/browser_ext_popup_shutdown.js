"use strict";

const { SidebarPopup } = ChromeUtils.importESModule(
  "resource:///modules/ExtensionPopups.sys.mjs"
);
const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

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

async function checkPopupCanceledWhileWaiting(stage) {
  const extension = getExtension();
  const sandbox = sinon.createSandbox();
  const requested = Promise.withResolvers();
  const released = Promise.withResolvers();
  let popup;
  let opening;
  let loaded = false;
  try {
    await extension.startup();
    loaded = true;
    await extension.awaitMessage("pageAction ready");
    popup = new SidebarPopup(
      extension.extension,
      window,
      extension.extension.baseURI.resolve("popup.html"),
      false,
      null
    );
    if (stage === "initialization") {
      sandbox.stub(SidebarController, "promiseInitialized").get(() => {
        requested.resolve();
        return released.promise;
      });
    } else {
      sandbox.stub(popup, "focus").callsFake(() => {
        requested.resolve();
        return released.promise;
      });
    }
    let settled = false;
    opening = popup.open().then(result => {
      settled = true;
      return result;
    });
    await requested.promise;
    await extension.unload();
    loaded = false;
    await TestUtils.waitForTick();
    Assert.ok(settled, "Unloading cancels the pending popup opening request");
    Assert.equal(await opening, false, "The canceled popup was not opened");
    Assert.ok(!popup.viewNode.isConnected, "The canceled surface is removed");
    Assert.ok(
      !SidebarController.extensionPopup,
      "The sidebar releases the popup"
    );
  } finally {
    released.resolve();
    sandbox.restore();
    popup?.destroy();
    if (loaded) {
      await extension.unload();
    }
    await opening;
  }
}

add_task(async function testUnloadWhileSidebarInitializing() {
  await checkPopupCanceledWhileWaiting("initialization");
});

add_task(async function testUnloadWhilePopupFocusPending() {
  await checkPopupCanceledWhileWaiting("focus");
});
