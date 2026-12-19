/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

let bookmarks;

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();
  bookmarks = await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.unfiledGuid,
    children: [
      { title: "First bookmark", url: "about:buildconfig" },
      { title: "Second bookmark", url: "about:mozilla" },
    ],
  });
  registerCleanupFunction(async () => {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function test_open_bookmarks_preserves_management_page() {
  for (const loadInTabs of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["browser.tabs.loadBookmarksInTabs", loadInTabs]],
    });
    try {
      for (const keyboard of [false, true]) {
        const bookmark = bookmarks[Number(keyboard)];
        const { component, contentWindow } =
          await BookmarksTestUtils.showBookmarks(window);
        const managerTab = gBrowser.selectedTab;
        const managerURI = managerTab.linkedBrowser.currentURI.spec;
        const row = await BookmarksTestUtils.revealItem(
          component,
          bookmark.guid
        );
        const opened = BrowserTestUtils.waitForNewTab(
          gBrowser,
          bookmark.url.href,
          true
        );
        if (keyboard) {
          row.focus();
          EventUtils.synthesizeKey("KEY_Enter", {}, contentWindow);
        } else {
          EventUtils.synthesizeMouseAtCenter(row, {}, contentWindow);
        }
        const tab = await opened;
        try {
          Assert.equal(
            gBrowser.selectedTab,
            tab,
            "Opening a bookmark activates its new tab"
          );
          Assert.equal(
            managerTab.linkedBrowser.currentURI.spec,
            managerURI,
            "Opening a bookmark preserves the management page with either global opening preference"
          );
          Assert.ok(
            component.isConnected,
            "The management document remains available"
          );
        } finally {
          BrowserTestUtils.removeTab(tab);
        }
      }
    } finally {
      BookmarksTestUtils.close(window);
      await SpecialPowers.popPrefEnv();
    }
  }
});

add_task(async function test_open_bookmark_folder_from_management() {
  const { component, contentWindow } =
    await BookmarksTestUtils.showBookmarks(window);
  const managerTab = gBrowser.selectedTab;
  const folder = await BookmarksTestUtils.revealItem(
    component,
    PlacesUtils.bookmarks.unfiledGuid
  );
  const opened = bookmarks.map(bookmark =>
    BrowserTestUtils.waitForNewTab(gBrowser, bookmark.url.href, false, true)
  );
  const tabs = [];
  try {
    EventUtils.synthesizeMouseAtCenter(folder, { button: 1 }, contentWindow);
    tabs.push(...(await Promise.all(opened)));
    Assert.equal(
      tabs.length,
      bookmarks.length,
      "Middle-click opens the folder's bookmarks"
    );
    Assert.ok(
      component.isConnected && managerTab.isConnected,
      "Bulk opening preserves the management document and tab"
    );
  } finally {
    for (const tab of tabs) {
      BrowserTestUtils.removeTab(tab);
    }
    BookmarksTestUtils.close(window);
  }
});
