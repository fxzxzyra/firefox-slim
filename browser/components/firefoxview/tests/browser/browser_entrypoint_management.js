/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_removing_button_should_close_tab() {
  await withFirefoxView({}, async browser => {
    let win = browser.documentGlobal;
    let tab = browser.getTabBrowser().getTabForBrowser(browser);
    let button = win.document.getElementById("firefox-view-button");
    await win.gCustomizeMode.removeFromArea(button, "toolbar-context-menu");
    ok(!tab.isConnected, "Tab should have been removed.");
    isnot(win.gBrowser.selectedTab, tab, "A different tab should be selected.");
  });
  CustomizableUI.reset();
});

add_task(async function test_button_moved() {
  await withFirefoxView({}, async browser => {
    let { FirefoxViewHandler } = browser.documentGlobal;
    CustomizableUI.addWidgetToArea(
      "firefox-view-button",
      CustomizableUI.AREA_NAVBAR,
      0
    );
    is(
      FirefoxViewHandler.button.closest("toolbar").id,
      "nav-bar",
      "Button is in the navigation toolbar"
    );
  });
  await withFirefoxView({}, async browser => {
    let { FirefoxViewHandler } = browser.documentGlobal;
    is(
      FirefoxViewHandler.button.closest("toolbar").id,
      "nav-bar",
      "Button remains in the navigation toolbar"
    );
  });
  CustomizableUI.reset();
});

add_task(async function test_downloads_reuses_management_tab() {
  await withFirefoxView({}, async browser => {
    const win = browser.documentGlobal;
    const tab = win.FirefoxViewHandler.tab;
    win.BrowserCommands.downloadsUI();
    await TestUtils.waitForCondition(
      () =>
        browser.contentDocument.querySelector("named-deck").selectedViewName ===
        "downloads",
      "The downloads command selects the downloads section"
    );
    is(
      win.FirefoxViewHandler.tab,
      tab,
      "Management navigation reuses the existing tab"
    );
    const downloads = browser.contentDocument.querySelector("view-downloads");
    await TestUtils.waitForCondition(
      () => downloads.downloadsWindow?.ContentAreaDownloadsView?.ownerVisible,
      "The complete downloads view is loaded"
    );
    const controller = downloads.downloadsWindow.ContentAreaDownloadsView;
    ok(
      controller.ownerVisible,
      "The selected downloads view suppresses attention"
    );
    win.FirefoxViewHandler.openTab("history");
    await TestUtils.waitForCondition(
      () =>
        browser.contentDocument.querySelector("named-deck").selectedViewName ===
        "history",
      "The history command changes sections"
    );
    is(
      win.FirefoxViewHandler.tab,
      tab,
      "Changing sections keeps the management tab"
    );
    ok(
      !controller.ownerVisible,
      "A hidden downloads section no longer suppresses attention"
    );
  });
});

add_task(async function test_bookmark_selection_survives_section_switch() {
  const { BookmarksTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/BookmarksTestUtils.sys.mjs"
  );
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Management selection fixture",
    url: "https://example.com/management-selection",
  });
  try {
    await withFirefoxView({}, async browser => {
      const win = browser.documentGlobal;
      const { component: tree } = await BookmarksTestUtils.showBookmarks(win);
      await tree.showInFolder(bookmark.guid);
      Assert.deepEqual(
        tree.treeView.getSelectedTabItems().map(item => item.guid),
        [bookmark.guid],
        "The requested bookmark is selected"
      );
      await win.FirefoxViewHandler.getView("history");
      const { component: restoredTree } =
        await BookmarksTestUtils.showBookmarks(win);
      Assert.equal(
        restoredTree,
        tree,
        "Section changes retain the bookmark view"
      );
      Assert.deepEqual(
        restoredTree.treeView.getSelectedTabItems().map(item => item.guid),
        [bookmark.guid],
        "Returning to bookmarks preserves the selection"
      );
    });
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});
