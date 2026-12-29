/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { showBookmarks } = BookmarksTestUtils;

const FIRST_URL = "https://example.com/";
const SECOND_URL = "https://example.org/";

registerCleanupFunction(async function () {
  await PlacesUtils.bookmarks.eraseEverything();
});

add_task(async function test_auxclick_bookmark_opens_in_new_tab() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: FIRST_URL,
    title: "Example Page",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const row = await getBookmarkRow(component.bookmarkList, bookmark);
  const promiseNewTab = BrowserTestUtils.waitForNewTab(gBrowser, FIRST_URL);
  // Keyboard focus lives on the listitem host, not its main link.
  AccessibilityUtils.setEnv({ focusableRule: false });
  try {
    EventUtils.synthesizeMouseAtCenter(row, { button: 1 }, contentWindow);
  } finally {
    AccessibilityUtils.resetEnv();
  }
  const tab = await promiseNewTab;
  Assert.equal(gBrowser.selectedTab, tab, "The new tab is active.");

  await PlacesUtils.bookmarks.remove(bookmark);
  BookmarksTestUtils.close(window);
  cleanUpExtraTabs();
});

add_task(async function test_auxclick_folder_opens_all_children_in_new_tabs() {
  const folder = await PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Example Folder",
  });
  await PlacesUtils.bookmarks.insert({
    parentGuid: folder.guid,
    url: FIRST_URL,
    title: "First Page",
  });
  await PlacesUtils.bookmarks.insert({
    parentGuid: folder.guid,
    url: SECOND_URL,
    title: "Second Page",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const folderDetails = await getBookmarkFolder(component.bookmarkList, folder);
  const middleClick = () =>
    EventUtils.synthesizeMouseAtCenter(
      folderDetails.querySelector("summary"),
      { button: 1 },
      contentWindow
    );
  const existingTabs = [...gBrowser.tabs];
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.tabs.warnOnOpen", true],
      ["browser.tabs.maxOpenBeforeWarn", 2],
    ],
  });
  try {
    const canceled = BrowserTestUtils.promiseAlertDialog("cancel");
    middleClick();
    await canceled;
    Assert.equal(
      gBrowser.tabs.length,
      existingTabs.length,
      "Cancel opens no tabs"
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }

  const newTabs = [FIRST_URL, SECOND_URL].map(url =>
    BrowserTestUtils.waitForNewTab(gBrowser, url)
  );
  middleClick();
  const openedTabs = await Promise.all(newTabs);
  const added = [...gBrowser.tabs].filter(tab => !existingTabs.includes(tab));
  Assert.equal(added.length, 2, "Only the two bookmarked pages opened");
  Assert.ok(
    openedTabs.every(tab => added.includes(tab)) &&
      existingTabs.every(tab => tab.isConnected),
    "Both pages open in new tabs and existing tabs remain open"
  );
  Assert.ok(!folderDetails.open, "Middle-click keeps the folder collapsed");

  await PlacesUtils.bookmarks.remove(folder);
  BookmarksTestUtils.close(window);
  cleanUpExtraTabs();
});

add_task(async function test_primary_click_preserves_management_tab() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: FIRST_URL,
    title: "Navigation fixture",
  });
  let openedTab;
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const managementTab = FirefoxViewHandler.tab;
    const row = await getBookmarkRow(component.bookmarkList, bookmark);
    const loaded = BrowserTestUtils.waitForNewTab(gBrowser, FIRST_URL);
    AccessibilityUtils.setEnv({ focusableRule: false });
    try {
      EventUtils.synthesizeMouseAtCenter(row.mainEl, {}, contentWindow);
    } finally {
      AccessibilityUtils.resetEnv();
    }
    openedTab = await loaded;
    Assert.equal(
      gBrowser.selectedTab,
      openedTab,
      "The bookmark opens in the foreground"
    );
    Assert.equal(
      FirefoxViewHandler.tab,
      managementTab,
      "Management keeps its own tab"
    );
    Assert.equal(
      managementTab.linkedBrowser.currentURI.spec,
      "about:firefoxview#bookmarks",
      "Opening a bookmark does not navigate the management page"
    );
  } finally {
    if (openedTab) {
      BrowserTestUtils.removeTab(openedTab);
    }
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});
