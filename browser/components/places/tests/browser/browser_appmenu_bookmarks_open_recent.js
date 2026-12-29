/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests that recently added bookmarks can be opened.
 */

const BASE_URL =
  "https://example.org/browser/browser/components/places/tests/browser/";
const bookmarkItems = [
  {
    url: `${BASE_URL}bookmark_dummy_1.html`,
    title: "Custom Title 1",
  },
  {
    url: `${BASE_URL}bookmark_dummy_2.html`,
    title: "Custom Title 2",
  },
];
let openedTabs = [];

async function openBookmarksPanelInAppMenu() {
  let mainViewShown = BrowserTestUtils.waitForEvent(
    PanelUI.mainView,
    "ViewShown"
  );
  PanelUI.menuButton.click();
  await mainViewShown;
  let bookmarksView = PanelMultiView.getViewNode(document, "PanelUI-bookmarks");
  let viewShown = BrowserTestUtils.waitForEvent(bookmarksView, "ViewShown");
  document.getElementById("appMenu-bookmarks-button").click();
  await viewShown;
}

async function openBookmarkedItemInNewTab(itemFromMenu) {
  let placesContext = document.getElementById("placesContext");
  let openContextMenuPromise = BrowserTestUtils.waitForEvent(
    placesContext,
    "popupshown"
  );
  EventUtils.synthesizeMouseAtCenter(itemFromMenu, {
    button: 2,
    type: "contextmenu",
  });
  await openContextMenuPromise;
  info("Opened context menu");

  let tabCreatedPromise = BrowserTestUtils.waitForNewTab(gBrowser, null, true);

  let openInNewTabOption = document.getElementById("placesContext_open:newtab");
  placesContext.activateItem(openInNewTabOption);
  info("Click open in new tab");

  let lastOpenedTab = await tabCreatedPromise;
  Assert.equal(
    lastOpenedTab.linkedBrowser.currentURI.spec,
    itemFromMenu._placesNode.uri,
    "Should have opened the correct URI"
  );
  openedTabs.push(lastOpenedTab);
}

async function closeBookmarksMenu() {
  if (PanelUI.panel.state !== "closed") {
    let hidden = BrowserTestUtils.waitForEvent(PanelUI.panel, "popuphidden");
    PanelUI.hide();
    await hidden;
  }
}

async function closeTabs() {
  for (var i = 0; i < openedTabs.length; i++) {
    await gBrowser.removeTab(openedTabs[i]);
  }
  Assert.equal(gBrowser.tabs.length, 1, "Should close all opened tabs");
}

async function getRecentlyBookmarkedItems() {
  const menu = document.getElementById("panelMenu_bookmarksMenu");
  const items = await TestUtils.waitForCondition(() => {
    const buttons = Array.from(menu.querySelectorAll("toolbarbutton")).slice(
      0,
      bookmarkItems.length
    );
    return (
      buttons.length === bookmarkItems.length &&
      buttons.every(button => button._placesNode) &&
      buttons
    );
  }, "Recently bookmarked items have loaded");

  for (const [index, item] of items.entries()) {
    const bookmark = bookmarkItems.at(-index - 1);
    Assert.equal(item._placesNode.uri, bookmark.url, "Newest bookmarks first");
    Assert.equal(item.getAttribute("label"), bookmark.title, "Bookmark title");
  }
  return items;
}

add_setup(async function () {
  await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.menuGuid,
    children: bookmarkItems,
  });
  await SpecialPowers.pushPrefEnv({
    set: [["browser.bookmarks.openInTabClosesMenu", false]],
  });

  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    CustomizableUI.reset();
  });
});

add_task(async function test_recently_added() {
  await openBookmarksPanelInAppMenu();

  let historyItems = await getRecentlyBookmarkedItems();

  for (let item of historyItems) {
    await openBookmarkedItemInNewTab(item);
  }

  await closeBookmarksMenu();

  registerCleanupFunction(async () => {
    await closeTabs();
  });
});
