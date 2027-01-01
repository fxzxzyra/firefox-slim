"use strict";

// This is a test for PageActions.sys.mjs, specifically the context menus.

ChromeUtils.defineESModuleGetters(this, {
  ExtensionCommon: "resource://gre/modules/ExtensionCommon.sys.mjs",
});

// Initialization.  Must run first.
add_setup(async function () {
  // The page action urlbar button, and therefore the panel, is only shown when
  // the current tab is actionable -- i.e., a normal web page.  about:blank is
  // not, so open a new tab first thing, and close it when this test is done.
  let tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    url: "http://example.com/",
  });
  registerCleanupFunction(async () => {
    BrowserTestUtils.removeTab(tab);
  });

  await initPageActionsTest();
});

// Opens the context menu on a non-built-in action.  (The context menu for
// built-in actions is tested in browser_page_action_menu.js.)
add_task(async function contextMenu() {
  // Add an extension with a page action so we can test its context menu.
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      name: "Page action test",
      page_action: { show_matches: ["<all_urls>"] },
    },
    useAddonManager: "temporary",
  });
  await extension.startup();
  let actionId = ExtensionCommon.makeWidgetId(extension.id);

  let cxmenu = document.getElementById("pageActionContextMenu");
  let manage = document.getElementById("pageActionContextMenuManageExtension");
  let remove = document.getElementById("pageActionContextMenuRemoveExtension");

  async function openMenu(button) {
    let shown = promisePanelShown("pageActionContextMenu");
    EventUtils.synthesizeMouseAtCenter(button, {
      type: "contextmenu",
      button: 2,
    });
    await shown;
    await TestUtils.waitForCondition(
      () =>
        BrowserTestUtils.isVisible(manage) &&
        !manage.disabled &&
        BrowserTestUtils.isVisible(remove) &&
        !remove.disabled,
      "The installed extension can be managed and removed"
    );
  }

  async function checkManage(button) {
    await openMenu(button);
    let hidden = promisePanelHidden("pageActionContextMenu");
    let opened = BrowserTestUtils.waitForNewTab(gBrowser, "about:addons");
    cxmenu.activateItem(manage);
    let tab = await opened;
    try {
      await hidden;
      await TestUtils.waitForCondition(
        () =>
          tab.linkedBrowser.contentDocument?.querySelector(
            `addon-card[addon-id="${extension.id}"][expanded]`
          ),
        "The manager shows details for the selected extension"
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }

  function waitForUrlbarButton() {
    return TestUtils.waitForCondition(
      () => BrowserPageActions.urlbarButtonNodeForActionID(actionId),
      "Waiting for the action after closing about:addons"
    );
  }

  let { prompt } = Services;
  try {
    await promiseOpenPageActionPanel();
    await checkManage(BrowserPageActions.panelButtonNodeForActionID(actionId));
    await checkManage(await waitForUrlbarButton());
    await openMenu(await waitForUrlbarButton());

    // Confirm the uninstall prompt.
    Services.prompt = {
      QueryInterface: ChromeUtils.generateQI(["nsIPromptService"]),
      confirmEx() {
        return 0;
      },
    };
    let hidden = promisePanelHidden("pageActionContextMenu");
    let uninstalled = promiseAddonUninstalled(extension.id);
    cxmenu.activateItem(remove);
    await Promise.all([hidden, uninstalled]);
  } finally {
    Services.prompt = prompt;
    await extension.unload();
  }

  // urlbar tests that run after this one can break if the mouse is left over
  // the area where the urlbar popup appears, which seems to happen due to the
  // above synthesized mouse events.  Move it over the urlbar.
  EventUtils.synthesizeMouseAtCenter(gURLBar.inputField, { type: "mousemove" });
  gURLBar.focus();
});

// The context menu shouldn't open on separators in the panel.
add_task(async function contextMenuOnSeparator() {
  // Add a non-built-in action so the built-in separator will appear in the
  // panel.
  let action = PageActions.addAction(
    new PageActions.Action({
      id: "contextMenuOnSeparator",
      title: "contextMenuOnSeparator",
      pinnedToUrlbar: true,
    })
  );

  // Open the panel and get the built-in separator.
  await promiseOpenPageActionPanel();
  let separator = BrowserPageActions.panelButtonNodeForActionID(
    PageActions.ACTION_ID_BUILT_IN_SEPARATOR
  );
  Assert.ok(separator, "The built-in separator should be in the panel");

  // Context-click it.  popupshowing should be fired, but by the time the event
  // reaches this listener, preventDefault should have been called on it.
  let showingPromise = BrowserTestUtils.waitForEvent(
    document.getElementById("pageActionContextMenu"),
    "popupshowing",
    false
  );
  EventUtils.synthesizeMouseAtCenter(separator, {
    type: "contextmenu",
    button: 2,
  });
  let event = await showingPromise;
  Assert.ok(
    event.defaultPrevented,
    "defaultPrevented should be true on popupshowing event"
  );

  // Click the main button to hide the main panel.
  EventUtils.synthesizeMouseAtCenter(BrowserPageActions.mainButtonNode, {});
  await promisePageActionPanelHidden();

  action.remove();

  // urlbar tests that run after this one can break if the mouse is left over
  // the area where the urlbar popup appears, which seems to happen due to the
  // above synthesized mouse events.  Move it over the urlbar.
  EventUtils.synthesizeMouseAtCenter(gURLBar.inputField, { type: "mousemove" });
  gURLBar.focus();
});

function promiseAddonUninstalled(addonId) {
  return new Promise(resolve => {
    let listener = {};
    listener.onUninstalled = addon => {
      if (addon.id == addonId) {
        AddonManager.removeAddonListener(listener);
        resolve();
      }
    };
    AddonManager.addAddonListener(listener);
  });
}
