/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.defineLazyGetter(this, "UrlbarTestUtils", () => {
  const { UrlbarTestUtils: module } = ChromeUtils.importESModule(
    "resource://testing-common/UrlbarTestUtils.sys.mjs"
  );
  module.init(this);
  return module;
});

const searches = [
  ["menu_searchBookmarks", "*", "bookmarkmenu"],
  ["menu_searchHistory", "^", "historymenu"],
  ["menu_searchTabs", "%", "historymenu"],
];

async function checkSearch(win, token, entry) {
  await UrlbarTestUtils.promiseSearchComplete(win);
  await UrlbarTestUtils.assertSearchMode(win, {
    ...win.gURLBar.searchModeForToken(token),
    entry,
  });
  await UrlbarTestUtils.exitSearchMode(win, { waitForSearch: false });
  await UrlbarTestUtils.promisePopupClose(win);
  win.gURLBar.handleRevert();
  win.gURLBar.blur();
}

add_task(async function test_search_in_current_window() {
  is(
    document.getElementById("menu_searchTabs").getAttribute("key"),
    "key_searchTabs",
    "Menu item shows the Search Tabs shortcut"
  );
  for (let [id, token, entry] of searches) {
    document.getElementById(id).doCommand();
    await checkSearch(window, token, entry);
  }
});

add_task(async function test_search_from_private_popup() {
  let popup = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
    all: false,
    features: "resizable,width=500,height=500",
  });
  try {
    ok(!popup.toolbar.visible, "The private popup has no toolbar");
    for (let [id, token, entry] of searches) {
      let opened = TestUtils.topicObserved("browser-delayed-startup-finished");
      popup.document.getElementById(id).doCommand();
      let [win] = await opened;
      try {
        ok(PrivateBrowsingUtils.isWindowPrivate(win), "Search stays private");
        await checkSearch(win, token, entry);
        ok(!gURLBar.searchMode, "The normal window stays out of search mode");
      } finally {
        await BrowserTestUtils.closeWindow(win);
      }
    }
  } finally {
    await BrowserTestUtils.closeWindow(popup);
  }
});
