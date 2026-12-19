/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_bookmarks_menu_opens_management() {
  SidebarController.hide();
  const menuItem = document.getElementById("bookmarksShowAll");
  try {
    menuItem.doCommand();
    await TestUtils.waitForCondition(() => {
      const browser = FirefoxViewHandler.tab?.linkedBrowser;
      return (
        browser?.contentDocument?.querySelector("named-deck")
          ?.selectedViewName === "bookmarks"
      );
    }, "The bookmarks command opens the bookmarks management section");
    Assert.equal(
      gBrowser.selectedTab,
      FirefoxViewHandler.tab,
      "The management tab is selected"
    );
    Assert.ok(
      !SidebarController.isOpen,
      "The command leaves the sidebar closed"
    );
  } finally {
    BookmarksTestUtils.close(window);
  }
});
