/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/* globals browser */

ChromeUtils.defineLazyGetter(this, "SidebarTestUtils", () => {
  const { SidebarTestUtils: utils } = ChromeUtils.importESModule(
    "resource://testing-common/SidebarTestUtils.sys.mjs"
  );
  utils.init(this);
  return utils;
});

// Verifies the alternate tab context menu layout, including move operations
// and the trailing WebExtension section.

const ALT_PREF = "browser.tabs.contextmenu.altstructure.enabled";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      [ALT_PREF, true],
      ["browser.tabs.groups.enabled", true],
    ],
  });
});

// The "move" operations (positions, Select All Tabs) are flattened into the
// #context_moveTabOptions ("Move Tab to") submenu rather than sitting at the
// top level as in the classic layout. Tab-group entries stay out of it.
add_task(async function test_move_operations_in_submenu() {
  await BrowserTestUtils.withNewTab("https://example.com", async () => {
    await openTabContextMenu(gBrowser.selectedTab);

    Assert.equal(
      document.getElementById("context_moveTabOptions").parentNode.id,
      "tabContextMenu",
      "'Move Tab to' is a top-level submenu"
    );

    for (const id of [
      "context_moveToStart",
      "context_moveToEnd",
      "context_openTabInWindow",
      "context_selectAllTabs",
    ]) {
      Assert.equal(
        document.getElementById(id).parentNode.id,
        "moveTabOptionsMenu",
        `#${id} is inside the "Move Tab to" submenu`
      );
    }

    // Group actions live in the "Add to Group" submenu instead.
    for (const id of [
      "context_moveTabToGroupNewGroup",
      "context_moveTabToSavedGroup",
    ]) {
      Assert.equal(
        document.getElementById(id).parentNode.id,
        "context_moveTabToGroupPopupMenu",
        `#${id} stays in its own (hidden) submenu`
      );
    }
    Assert.ok(
      document.getElementById("context_moveTabToGroup").hidden,
      "the classic group submenu is hidden"
    );
    Assert.ok(
      document.getElementById("context_moveTabToGroupSeparator").hidden,
      "no group separator in 'Move Tab to'"
    );

    const positions = [
      "context_openTabInWindow",
      "context_moveTabPositionsSeparator",
      "context_moveToStart",
      "context_moveToEnd",
    ].map(id => document.getElementById(id));
    for (let i = 1; i < positions.length; i++) {
      Assert.ok(
        positions[i - 1].compareDocumentPosition(positions[i]) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        `#${positions[i].id} follows #${positions[i - 1].id}`
      );
    }
    Assert.ok(
      !document.getElementById("context_moveTabPositionsSeparator").hidden,
      "positions separator is shown"
    );

    // Close Duplicates is flattened into the "Close Multiple" submenu.
    Assert.equal(
      document.getElementById("context_closeDuplicateTabs").parentNode.id,
      "closeTabOptions",
      "Close Duplicates is inside the Close Multiple submenu"
    );

    Assert.ok(
      !document.getElementById("context_closeOtherTabsSeparator").hidden,
      "The separator before Close Other Tabs is shown"
    );

    await closeTabContextMenu();
  });
});

// "Add to Group" is a top-level submenu holding New Group, the open groups and
// the Closed Groups submenu.
add_task(async function test_add_to_group_menu() {
  const otherTab = await addTabTo(gBrowser, "https://example.com/");
  const group = gBrowser.addTabGroup([otherTab], { label: "Alt Group" });
  const initialGroupSize = group.tabs.length;

  await BrowserTestUtils.withNewTab("https://example.com", async () => {
    const tab = gBrowser.selectedTab;
    await openTabContextMenu(tab);

    const addToGroup = document.getElementById("context_addTabToGroup");
    Assert.equal(
      addToGroup.parentNode.id,
      "tabContextMenu",
      "'Add to Group' is a top-level submenu"
    );
    Assert.ok(!addToGroup.hidden, "'Add to Group' is shown");

    for (const id of [
      "context_addTabToGroupNewGroup",
      "add-tab-to-group-separator",
      "context_addTabToSavedGroup",
    ]) {
      Assert.equal(
        document.getElementById(id).parentNode.id,
        "context_addTabToGroupPopupMenu",
        `#${id} is inside the "Add to Group" submenu`
      );
    }

    await moveToGroup(addToGroup, group);
    Assert.equal(tab.group, group, "tab moved into proper group");
    Assert.equal(
      group.tabs.length,
      initialGroupSize + 1,
      "group contains an extra tab"
    );
  });

  await removeTabGroup(group);
});

async function moveToGroup(addToGroup, group) {
  const popup = addToGroup.menupopup;
  const popupShown = BrowserTestUtils.waitForPopupEvent(popup, "shown");
  addToGroup.openMenu(true);
  await popupShown;

  const groupItem = popup.querySelector(
    `:scope > [tab-group-id="${group.id}"]`
  );
  Assert.ok(groupItem, "the open group is listed in 'Add to Group'");

  const menuHidden = BrowserTestUtils.waitForPopupEvent(
    document.getElementById("tabContextMenu"),
    "hidden"
  );
  popup.activateItem(groupItem);
  await menuHidden;
}

add_task(async function test_add_split_view_to_group() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.tabs.splitView.enabled", true]],
  });
  const groupTab = await addTabTo(gBrowser, "https://example.com/");
  const group = gBrowser.addTabGroup([groupTab]);
  const tab1 = await addTabTo(gBrowser, "https://example.com/");
  const tab2 = await addTabTo(gBrowser, "https://example.com/");
  const addToGroup = document.getElementById("context_addTabToGroup");

  const splitView = gBrowser.addTabSplitView([tab1, tab2]);
  await openTabContextMenu(tab1);
  await moveToGroup(addToGroup, group);
  for (const tab of [tab1, tab2]) {
    Assert.equal(tab.splitview, splitView, "The split view stays intact");
    Assert.equal(tab.group, group, "Both tabs move into the chosen group");
  }

  await removeTabGroup(group);
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_add_to_group_without_groups() {
  Assert.equal(gBrowser.getAllTabGroups().length, 0, "no open groups");
  const tab = await addTabTo(gBrowser, "https://example.com/");
  const addToGroup = document.getElementById("context_addTabToGroup");

  await openTabContextMenu(tab);
  Assert.ok(!addToGroup.hidden, "'Add to Group' is shown");
  await closeTabContextMenu();

  await SpecialPowers.pushPrefEnv({
    set: [["browser.tabs.groups.enabled", false]],
  });
  await openTabContextMenu(tab);
  Assert.ok(addToGroup.hidden, "'Add to Group' is hidden without tab groups");
  await closeTabContextMenu();
  await SpecialPowers.popPrefEnv();

  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_undo_close_tab_disabled_when_empty() {
  Services.obs.notifyObservers(null, "browser:purge-session-history");
  Assert.equal(
    SessionStore.getClosedTabCountForWindow(window),
    0,
    "no closed tabs remain"
  );

  await BrowserTestUtils.withNewTab("https://example.com", async () => {
    await openTabContextMenu(gBrowser.selectedTab);

    const undoCloseTab = document.getElementById("context_undoCloseTab");
    Assert.ok(undoCloseTab.disabled, "'Reopen Closed Tab' is disabled");

    await closeTabContextMenu();
  });
});

// A WebExtension tab context menu item appears in the trailing extensions
// section (after the layout's managed items), which the alt layout leaves open.
add_task(async function test_extension_item_in_extensions_section() {
  const extension = ExtensionTestUtils.loadExtension({
    manifest: { permissions: ["menus"] },
    background() {
      browser.menus.create(
        { id: "alt-ext-item", title: "Alt Ext Item", contexts: ["tab"] },
        () => browser.test.sendMessage("ready")
      );
    },
  });
  await extension.startup();
  await extension.awaitMessage("ready");

  await BrowserTestUtils.withNewTab("https://example.com", async () => {
    const menu = await openTabContextMenu(gBrowser.selectedTab);

    let extItem;
    await BrowserTestUtils.waitForMutationCondition(
      menu,
      { childList: true },
      () => {
        extItem = menu.querySelector(':scope > menuitem[label="Alt Ext Item"]');
        return !!extItem;
      }
    );

    Assert.equal(
      extItem.parentNode,
      menu,
      "extension item is a top-level child of the tab context menu"
    );
    Assert.ok(
      document
        .getElementById("context_undoCloseTab")
        .compareDocumentPosition(extItem) & Node.DOCUMENT_POSITION_FOLLOWING,
      "extension item follows the layout's managed items (trailing extensions section)"
    );

    await closeTabContextMenu();
  });

  await extension.unload();
  // Close the panel opened by installing the extension
  SidebarTestUtils.closePanel(window);
});
