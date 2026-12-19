/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const scriptPage = url =>
  `<html><head><meta charset="utf-8"><script src="${url}"></script></head><body></body></html>`;

async function checkActivationPermissions(manifestVersion) {
  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.com/"
  );
  const actionKey = manifestVersion === 3 ? "action" : "browser_action";
  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      manifest_version: manifestVersion,
      [actionKey]: { default_popup: "popup.html", default_area: "navbar" },
      permissions:
        manifestVersion === 3 ? ["activeTab", "scripting"] : ["activeTab"],
    },
    background() {
      browser.test.onMessage.addListener(async message => {
        if (message === "disable") {
          await (browser.action || browser.browserAction).disable();
          browser.test.sendMessage("disabled");
          return;
        }
        const [tab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        let url = null;
        try {
          if (browser.runtime.getManifest().manifest_version === 3) {
            const results = await browser.scripting.executeScript({
              target: { tabId: tab.id },
              func: () => location.href,
            });
            url = results[0].result;
          } else {
            [url] = await browser.tabs.executeScript(tab.id, {
              code: "location.href",
            });
          }
        } catch (error) {
          browser.test.assertTrue(
            !!error,
            "Script execution is denied before activation"
          );
        }
        browser.test.sendMessage("access", {
          url,
          popupViews: browser.extension.getViews({ type: "popup" }).length,
        });
      });
    },
    files: { "popup.html": "<!doctype html><title>Action</title>" },
  });
  try {
    await extension.startup();
    async function check(url, popupViews) {
      extension.sendMessage("inspect");
      Assert.deepEqual(await extension.awaitMessage("access"), {
        url,
        popupViews,
      });
    }
    await check(null, 0);
    const widget = getBrowserActionWidget(extension).forWindow(window);
    EventUtils.synthesizeMouseAtCenter(
      widget.node,
      { type: "mouseover" },
      window
    );
    await check(null, 0);
    EventUtils.synthesizeMouseAtCenter(
      widget.node,
      { type: "mousedown", button: 0 },
      window
    );
    await check(null, 0);
    EventUtils.synthesizeMouseAtCenter(gURLBar, { type: "mousemove" }, window);
    EventUtils.synthesizeMouseAtCenter(
      gURLBar,
      { type: "mouseup", button: 0 },
      window
    );
    await check(null, 0);

    const shown = awaitExtensionPanel(extension);
    await clickBrowserAction(extension);
    await shown;
    await check("https://example.com/", 1);
    await closeBrowserAction(extension);
    await check("https://example.com/", 0);
    const navigated = BrowserTestUtils.browserLoaded(
      tab.linkedBrowser,
      false,
      "https://example.org/"
    );
    BrowserTestUtils.startLoadingURIString(
      tab.linkedBrowser,
      "https://example.org/"
    );
    await navigated;
    await check(null, 0);

    extension.sendMessage("disable");
    await extension.awaitMessage("disabled");
    await clickBrowserAction(extension);
    await check(null, 0);
  } finally {
    await extension.unload();
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_browser_action_activation_permissions() {
  await checkActivationPermissions(2);
});

add_task(async function test_action_activation_permissions() {
  await checkActivationPermissions(3);
});

add_task(async function testBrowserActionTabPopulation() {
  // Note: This test relates to https://bugzilla.mozilla.org/show_bug.cgi?id=1310019
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_action: {
        default_popup: "popup.html",
        default_area: "navbar",
        browser_style: true,
      },
      permissions: ["activeTab"],
    },

    files: {
      "popup.html": scriptPage("popup.js"),
      "popup.js": function () {
        browser.tabs.query({ active: true, currentWindow: true }).then(tabs => {
          browser.test.assertEq(
            "mochitest index /",
            tabs[0].title,
            "Tab has the expected title on first click"
          );
          browser.test.sendMessage("tabTitle");
        });
      },
    },
  });

  let win = await BrowserTestUtils.openNewBrowserWindow();
  BrowserTestUtils.startLoadingURIString(
    win.gBrowser.selectedBrowser,
    "https://example.com/"
  );
  await BrowserTestUtils.browserLoaded(win.gBrowser.selectedBrowser);

  // Make sure the mouse isn't hovering over the browserAction widget.
  EventUtils.synthesizeMouseAtCenter(win.gURLBar, { type: "mousemove" }, win);

  await extension.startup();

  let widget = getBrowserActionWidget(extension).forWindow(win);
  EventUtils.synthesizeMouseAtCenter(widget.node, { type: "mousemove" }, win);
  EventUtils.synthesizeMouseAtCenter(
    widget.node,
    { type: "mousedown", button: 0 },
    win
  );

  EventUtils.synthesizeMouseAtCenter(
    widget.node,
    { type: "mouseup", button: 0 },
    win
  );

  await extension.awaitMessage("tabTitle");

  await extension.unload();
  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_popup_closes_before_load_completes() {
  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_action: { default_popup: "popup.html", default_area: "navbar" },
    },
    files: {
      "popup.html": scriptPage("popup.js"),
      "popup.js"() {
        browser.test.sendMessage("closing");
        window.close();
      },
    },
  });
  await extension.startup();
  await clickBrowserAction(extension);
  await extension.awaitMessage("closing");
  await TestUtils.waitForCondition(
    () => !SidebarController.extensionPopup,
    "window.close removes the popup even before its load completes"
  );
  await extension.unload();
});
