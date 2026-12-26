/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { CustomizableUITestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/CustomizableUITestUtils.sys.mjs"
);

add_task(async function toolbarBookmarkShowInFolder() {
  const parentFolder = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Show-in-folder parent",
  });
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: parentFolder.guid,
    url: "https://example.com/show-in-folder",
    title: "Show-in-folder bookmark",
  });
  const menu = new CustomizableUITestUtils(window);
  try {
    await menu.openMainMenu();
    const bookmarksView = document.getElementById("PanelUI-bookmarks");
    const shown = BrowserTestUtils.waitForEvent(bookmarksView, "ViewShown");
    document.getElementById("appMenu-bookmarks-button").click();
    await shown;

    const list = document.getElementById("panelMenu_bookmarksMenu");
    const listItem = [...list.children].find(
      node => node.label === bookmark.title
    );
    Assert.ok(listItem, "The saved bookmark is available in the menu");
    const contextMenu = document.getElementById("placesContext");
    const popup = BrowserTestUtils.waitForEvent(contextMenu, "popupshown");
    EventUtils.synthesizeMouseAtCenter(listItem, {
      button: 2,
      type: "contextmenu",
    });
    await popup;
    contextMenu.activateItem(
      document.getElementById("placesContext_showInFolder")
    );

    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    await TestUtils.waitForCondition(
      () => component.treeView.getSelectedTabItems()[0]?.guid === bookmark.guid,
      "The menu command selects the bookmark in Firefox View"
    );
    const selected = component.treeView.getSelectedTabItems();
    Assert.equal(selected.length, 1, "Only the requested bookmark is selected");
    Assert.equal(selected[0].title, bookmark.title);
    Assert.equal(selected[0].url, bookmark.url.href);
    const summary = component
      .getNodesInOrder()
      .find(node => node.item.guid === parentFolder.guid).domNode;
    Assert.ok(summary.parentElement.open, "The containing folder is expanded");

    summary.scrollIntoView({ block: "nearest" });
    EventUtils.synthesizeMouseAtCenter(summary, {}, contentWindow);
    await TestUtils.waitForCondition(
      () =>
        component.treeView.getSelectedTabItems()[0]?.guid === parentFolder.guid,
      "An inactive folder remains reachable through the tree's roving focus"
    );
  } finally {
    const contextMenu = document.getElementById("placesContext");
    if (contextMenu.state !== "closed") {
      const hidden = BrowserTestUtils.waitForEvent(contextMenu, "popuphidden");
      contextMenu.hidePopup();
      await hidden;
    }
    if (PanelUI.panel.state === "open") {
      await menu.hideMainMenu();
    } else if (PanelUI.panel.state !== "closed") {
      await BrowserTestUtils.waitForEvent(PanelUI.panel, "popuphidden");
    }
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(parentFolder.guid);
  }
});
