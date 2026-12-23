"use strict";

const { BookmarksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BookmarksTestUtils.sys.mjs"
);

function bookmarkContextMenuExtension() {
  return ExtensionTestUtils.loadExtension({
    manifest: {
      permissions: ["contextMenus", "bookmarks"],
    },
    async background() {
      const CONTEXT_ENTRY_LABEL = "Test Context Entry ";

      browser.contextMenus.create(
        {
          title: CONTEXT_ENTRY_LABEL,
          contexts: ["bookmark"],
          onclick: info => {
            browser.test.sendMessage(`clicked`, info.bookmarkId);
          },
        },
        () => {
          browser.test.assertEq(
            browser.runtime.lastError,
            null,
            "Created context menu"
          );
          browser.test.sendMessage("created", CONTEXT_ENTRY_LABEL);
        }
      );
    },
  });
}

add_task(async function test_bookmark_sidebar_contextmenu() {
  const { component, contentWindow } =
    await BookmarksTestUtils.showBookmarks(window);
  const menu = document.getElementById("firefoxview-bookmarks-context-menu");

  const tabList = component.bookmarkList;
  const getFolderForGuid = targetGuid => {
    // Empty folders render as <div class="bookmark-folder-label">
    // Non-empty ones render as <details><summary>
    const el = [
      ...tabList.shadowRoot.querySelectorAll("details, .bookmark-folder-label"),
    ].find(({ guid }) => guid === targetGuid);
    return el?.localName === "details" ? el.querySelector("summary") : el;
  };
  const rootFolderGuids = [
    PlacesUtils.bookmarks.toolbarGuid,
    PlacesUtils.bookmarks.menuGuid,
    PlacesUtils.bookmarks.unfiledGuid,
  ];
  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => rootFolderGuids.every(getFolderForGuid)
  );

  const extension = bookmarkContextMenuExtension();
  await extension.startup();
  const context_entry_label = await extension.awaitMessage("created");

  for (const guid of rootFolderGuids) {
    info(`Testing context menu for root folder "${guid}"`);
    const folderEl = getFolderForGuid(guid);
    ok(folderEl, `Folder element for ${guid} is rendered.`);

    const shown = BrowserTestUtils.waitForEvent(menu, "popupshown");
    EventUtils.synthesizeMouseAtCenter(
      folderEl,
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    await shown;

    const menuItem = menu.getElementsByAttribute(
      "label",
      context_entry_label
    )[0];
    ok(menuItem, `Extension menu item is present for ${guid}.`);
    closeChromeContextMenu("firefoxview-bookmarks-context-menu", menuItem);

    const actualBookmarkID = await extension.awaitMessage("clicked");
    Assert.equal(actualBookmarkID, guid, "bookmarkIDs match");
  }

  await extension.unload();
  BookmarksTestUtils.close(window);
});

add_task(async function test_saved_query_context_has_only_real_bookmark_ids() {
  const { PlacesTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/PlacesTestUtils.sys.mjs"
  );
  const url = "https://extension-query.example.com/visited";
  await PlacesTestUtils.addVisits(url);
  const query = PlacesUtils.history.getNewQuery();
  query.domain = "extension-query.example.com";
  query.domainIsHost = true;
  const options = PlacesUtils.history.getNewQueryOptions();
  const savedQuery = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Extension query fixture",
    url: PlacesUtils.history.queryToQueryString(query, options),
  });
  const extension = bookmarkContextMenuExtension();
  const menu = document.getElementById("firefoxview-bookmarks-context-menu");
  await extension.startup();
  const label = await extension.awaitMessage("created");
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const toolbar = await BookmarksTestUtils.openToolbarFolder(
      component.bookmarkList
    );
    const toolbarList = toolbar.querySelector("bookmark-list");
    const folder = await BookmarksTestUtils.findBookmarkItemByGuid(
      toolbarList,
      "folderEls",
      savedQuery.guid
    );
    await BookmarksTestUtils.openFolder(folder);
    const list = folder.querySelector("bookmark-list");
    const row = await BrowserTestUtils.waitForMutationCondition(
      list.shadowRoot,
      { childList: true, subtree: true },
      () => [...list.rowEls].find(item => item.url === url)
    );
    let shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
    EventUtils.synthesizeMouseAtCenter(
      row,
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    await shown;
    Assert.equal(
      menu.getElementsByAttribute("label", label).length,
      0,
      "History query results do not expose page GUIDs to bookmark menu extensions"
    );
    const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.hidePopup();
    await hidden;

    shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
    EventUtils.synthesizeMouseAtCenter(
      folder.querySelector("summary"),
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    await shown;
    const menuItem = menu.getElementsByAttribute("label", label)[0];
    Assert.ok(
      menuItem,
      "A saved query is a real bookmark and exposes bookmark menus"
    );
    closeChromeContextMenu(menu.id, menuItem);
    Assert.equal(
      await extension.awaitMessage("clicked"),
      savedQuery.guid,
      "The saved query reports its own bookmark ID"
    );
  } finally {
    if (menu.state !== "closed") {
      const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
      menu.hidePopup();
      await hidden;
    }
    BookmarksTestUtils.close(window);
    await extension.unload();
    await PlacesUtils.bookmarks.remove(savedQuery.guid);
    await PlacesUtils.history.remove(url);
  }
});
