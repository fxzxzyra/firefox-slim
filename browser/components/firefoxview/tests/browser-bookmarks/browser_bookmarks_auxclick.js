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
  const innerList = await expandToolbarFolder(component.bookmarkList);

  await BrowserTestUtils.waitForMutationCondition(
    innerList.shadowRoot,
    { childList: true, subtree: true },
    () => innerList.rowEls.length
  );
  const row = [...innerList.rowEls].find(
    ({ title }) => title === "Example Page"
  );
  Assert.ok(row, "Bookmark row is present.");

  info("Middle-click the bookmark row.");
  const promiseNewTab = BrowserTestUtils.waitForNewTab(gBrowser, FIRST_URL);
  // The row's keyboard focus lives on the listitem host, so its main link is
  // intentionally tabindex="-1". Disable the focusable a11y check around the
  // synthesized click, matching the other sidebar tab-list tests.
  AccessibilityUtils.setEnv({ focusableRule: false });
  EventUtils.synthesizeMouseAtCenter(row, { button: 1 }, contentWindow);
  AccessibilityUtils.resetEnv();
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
  const innerList = await expandToolbarFolder(component.bookmarkList);

  await BrowserTestUtils.waitForMutationCondition(
    innerList.shadowRoot,
    { childList: true, subtree: true },
    () => [...innerList.folderEls].some(({ guid }) => guid === folder.guid)
  );
  const folderDetails = [...innerList.folderEls].find(
    ({ guid }) => guid === folder.guid
  );
  Assert.ok(folderDetails, "Sub-folder is rendered.");
  Assert.ok(!folderDetails.open, "Sub-folder starts collapsed.");

  info("Middle-click the folder summary.");
  const existingTabs = new Set(gBrowser.tabs);
  const newTabs = [FIRST_URL, SECOND_URL].map(url =>
    BrowserTestUtils.waitForNewTab(gBrowser, url)
  );
  EventUtils.synthesizeMouseAtCenter(
    folderDetails.querySelector("summary"),
    { button: 1 },
    contentWindow
  );
  const openedTabs = await Promise.all(newTabs);
  Assert.equal(openedTabs.length, 2, "Both folder children opened in new tabs");
  Assert.ok(
    openedTabs.every(tab => !existingTabs.has(tab)),
    "Opening the folder preserves existing tabs"
  );
  Assert.ok(
    !folderDetails.open,
    "Middle-click did not toggle the folder open."
  );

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
    const list = await expandToolbarFolder(component.bookmarkList);
    const row = await TestUtils.waitForCondition(() =>
      [...list.rowEls].find(item => item.guid === bookmark.guid)
    );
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
