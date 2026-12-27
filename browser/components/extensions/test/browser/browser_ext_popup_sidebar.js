/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { SidebarPopup } = ChromeUtils.importESModule(
  "resource:///modules/ExtensionPopups.sys.mjs"
);

add_task(async function test_popup_sidebar_identity_focus_and_lifecycle() {
  SidebarTestUtils.restoreStateAtCleanup(window);
  await SpecialPowers.pushPrefEnv({
    set: [["sidebar.animation.enabled", false]],
  });
  const extension = ExtensionTestUtils.loadExtension({
    useAddonManager: "temporary",
    manifest: {
      browser_action: { default_popup: "popup.html", default_area: "navbar" },
      sidebar_action: { default_panel: "sidebar.html", open_at_install: false },
      page_action: {
        default_popup: "popup.html",
        show_matches: ["<all_urls>"],
      },
    },
    background() {
      let serial = 0;
      let popupPort;
      let reportDisconnects = true;
      browser.runtime.onConnect.addListener(port => {
        if (port.name !== "popup") {
          return;
        }
        popupPort = port;
        const session = ++serial;
        browser.test.sendMessage("popup-connected", session);
        port.onDisconnect.addListener(() => {
          if (popupPort === port) {
            popupPort = null;
          }
          if (reportDisconnects) {
            browser.test.sendMessage("popup-disconnected", session);
          }
        });
      });
      browser.test.onMessage.addListener(message => {
        if (message === "inspect") {
          browser.test.sendMessage("views", {
            popup: browser.extension.getViews({ type: "popup" }).length,
            sidebar: browser.extension.getViews({ type: "sidebar" }).length,
            connected: !!popupPort,
          });
        } else if (message === "stop-disconnect-reports") {
          reportDisconnects = false;
          browser.test.sendMessage("disconnect-reports-stopped");
        } else if (message === "close-popup") {
          popupPort.postMessage("close");
        }
      });
    },
    files: {
      "popup.html":
        '<!doctype html><script src="popup.js"></script><button>Popup control</button>',
      "popup.js": function () {
        const port = browser.runtime.connect({ name: "popup" });
        port.onMessage.addListener(message => {
          if (message === "close") {
            window.close();
          }
        });
        window.addEventListener(
          "load",
          () => {
            browser.test.sendMessage(
              "popup-context",
              browser.extension.getViews({ type: "popup" }).includes(window)
            );
          },
          { once: true }
        );
      },
      "sidebar.html": '<!doctype html><script src="sidebar.js"></script>',
      "sidebar.js": function () {
        window.addEventListener(
          "load",
          () => browser.test.sendMessage("native-sidebar-ready"),
          { once: true }
        );
      },
    },
  });
  let loaded = false;
  try {
    await extension.startup();
    loaded = true;
    const controller = SidebarController;
    const nativePanel = controller
      .getExtensions()
      .find(panel => panel.extensionId === extension.id).view;
    await controller.show(nativePanel);
    await extension.awaitMessage("native-sidebar-ready");
    const previous = controller.getUIState();

    async function openPopup(session, pageAction = false) {
      const shown = awaitExtensionPanel(extension);
      if (pageAction) {
        await clickPageAction(extension);
      } else {
        await clickBrowserAction(extension);
      }
      const browser = await shown;
      Assert.equal(await extension.awaitMessage("popup-connected"), session);
      Assert.ok(
        await extension.awaitMessage("popup-context"),
        "The document remains a popup API view"
      );
      Assert.equal(browser.getAttribute("webextension-view-type"), "popup");
      Assert.equal(controller.extensionPopup.browser, browser);
      Assert.ok(controller.isOpen, "The popup occupies the real sidebar");
      return browser;
    }

    await BrowserTestUtils.withNewTab("https://example.com", async browser => {
      const first = await openPopup(1);
      const popup = controller.extensionPopup;
      const persisted = controller.getUIState();
      Assert.equal(
        persisted.command,
        previous.command,
        "The native panel selection is retained"
      );
      Assert.ok(
        !persisted.panelOpen,
        "The popup is excluded from restored state"
      );
      await BrowserTestUtils.synthesizeMouseAtCenter("body", {}, browser);
      await window.promiseDocumentFlushed(() => {});
      extension.sendMessage("inspect");
      Assert.deepEqual(
        await extension.awaitMessage("views"),
        { popup: 1, sidebar: 0, connected: true },
        "Webpage focus preserves the popup without exposing it as a sidebarAction"
      );
      Assert.equal(controller.extensionPopup, popup);
      Assert.ok(first.isConnected);

      const other = await BrowserTestUtils.openNewBrowserWindow({
        openerWindow: window,
      });
      try {
        await SidebarTestUtils.waitForInitialized(other);
        Assert.ok(
          !other.SidebarController.extensionPopup,
          "A new window does not adopt a popup"
        );
        Assert.ok(
          !other.SidebarController.isOpen,
          "The transient open state is not adopted"
        );
      } finally {
        await BrowserTestUtils.closeWindow(other);
      }
      await controller.panelHeader.updateComplete;
      controller.panelHeader.closeButton.click();
      Assert.equal(await extension.awaitMessage("popup-disconnected"), 1);
      Assert.ok(!first.isConnected, "The close button destroys the document");
      Assert.ok(!controller.extensionPopup);

      const second = await openPopup(2);
      Assert.notEqual(
        second,
        first,
        "Reopening creates a new browser and document"
      );
      extension.sendMessage("close-popup");
      Assert.equal(await extension.awaitMessage("popup-disconnected"), 2);
      Assert.ok(!second.isConnected, "window.close destroys only the popup");
      Assert.ok(!window.closed);

      const third = await openPopup(3);
      await controller.show(nativePanel);
      Assert.equal(await extension.awaitMessage("popup-disconnected"), 3);
      await extension.awaitMessage("native-sidebar-ready");
      Assert.ok(
        !third.isConnected,
        "Switching to sidebarAction destroys the popup"
      );
      Assert.equal(controller.currentID, nativePanel);

      const fourth = await openPopup(4);
      const fifth = await openPopup(5, true);
      Assert.equal(await extension.awaitMessage("popup-disconnected"), 4);
      Assert.ok(
        !fourth.isConnected,
        "Page action replaces the browser action even when both use the same URL"
      );
      await BrowserTestUtils.withNewTab("https://example.org", async () => {
        const sixth = await openPopup(6, true);
        Assert.equal(await extension.awaitMessage("popup-disconnected"), 5);
        Assert.ok(
          !fifth.isConnected,
          "Activation on another tab creates a fresh popup"
        );
        const owner = await BrowserTestUtils.openNewBrowserWindow();
        let ownedBrowser;
        try {
          const shown = awaitExtensionPanel(extension, owner);
          await clickBrowserAction(extension, owner);
          ownedBrowser = await shown;
          Assert.equal(await extension.awaitMessage("popup-connected"), 7);
          Assert.ok(await extension.awaitMessage("popup-context"));
        } finally {
          await BrowserTestUtils.closeWindow(owner);
        }
        Assert.equal(await extension.awaitMessage("popup-disconnected"), 7);
        Assert.equal(
          SidebarPopup.for(extension.extension, owner),
          undefined,
          "Closing the owning window releases its popup registration"
        );
        Assert.ok(
          !ownedBrowser.isConnected,
          "Closing the owning window destroys its popup document"
        );
        Assert.ok(
          sixth.isConnected,
          "Closing another window preserves this window's popup"
        );

        extension.sendMessage("stop-disconnect-reports");
        await extension.awaitMessage("disconnect-reports-stopped");
        await extension.unload();
        loaded = false;
        Assert.ok(
          !sixth.isConnected,
          "Unloading the extension destroys its popup"
        );
        Assert.ok(!controller.extensionPopup);
      });
    });
  } finally {
    if (loaded) {
      await extension.unload();
    }
    await SpecialPowers.popPrefEnv();
  }
});
