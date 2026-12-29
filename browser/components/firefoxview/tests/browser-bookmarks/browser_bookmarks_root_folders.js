/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

const { showBookmarks } = BookmarksTestUtils;

let innerFolderGuid;
let menuBookmark;

add_setup(async function () {
  const toolbarItems = await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.toolbarGuid,
    children: [
      { url: "https://example.com/outer-a", title: "Outer Bookmark A" },
      { url: "https://example.com/outer-b", title: "Outer Bookmark B" },
      {
        type: PlacesUtils.bookmarks.TYPE_FOLDER,
        title: "Inner Folder",
        children: [
          { url: "https://example.com/inner-a", title: "Inner Bookmark A" },
          { url: "https://example.com/inner-b", title: "Inner Bookmark B" },
        ],
      },
    ],
  });
  innerFolderGuid = toolbarItems.find(
    ({ type }) => type === PlacesUtils.bookmarks.TYPE_FOLDER
  ).guid;

  menuBookmark = await addBookmark({
    url: "https://example.com/menu",
    title: "Menu Bookmark",
    parentGuid: PlacesUtils.bookmarks.menuGuid,
  });
});

registerCleanupFunction(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
});

function getRootFolderEl({ bookmarkList }, guid) {
  return BookmarksTestUtils.findBookmarkItemByGuid(
    bookmarkList,
    "folderEls",
    guid
  );
}

async function waitForMenuBookmark() {
  const inMenu = event => event.parentGuid === PlacesUtils.bookmarks.menuGuid;
  const events = await PlacesTestUtils.waitForNotification(
    "bookmark-added",
    batch => batch.some(inMenu)
  );
  return PlacesUtils.bookmarks.fetch(events.find(inMenu).guid);
}

function checkPlaceUrlForBookmark(bookmark, expectedTargetGuid) {
  Assert.equal(
    bookmark.type,
    PlacesUtils.bookmarks.TYPE_BOOKMARK,
    "Pasted item is a bookmark row, not a folder."
  );
  Assert.equal(
    bookmark.url.toString(),
    `place:parent=${expectedTargetGuid}`,
    "Pasted bookmark links to the expected folder."
  );
}

const editItem = document.getElementById(
  "firefoxview-bookmarks-context-edit-bookmark"
);
const deleteItem = document.getElementById(
  "firefoxview-bookmarks-context-delete-bookmark"
);
const cutItem = document.getElementById("firefoxview-bookmarks-context-cut");

add_task(async function test_destructive_actions_disabled_for_root_folders() {
  const { component } = await showBookmarks(window);
  const toolbarFolder = await getRootFolderEl(
    component,
    PlacesUtils.bookmarks.toolbarGuid
  );
  const summary = toolbarFolder.querySelector("summary");

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  await openAndWaitForContextMenu(contextMenu, summary);

  Assert.ok(
    editItem.disabled,
    "Edit is disabled on the Bookmarks Toolbar root."
  );
  Assert.ok(
    deleteItem.disabled,
    "Delete is disabled on the Bookmarks Toolbar root."
  );
  Assert.ok(cutItem.disabled, "Cut is disabled on the Bookmarks Toolbar root.");

  contextMenu.hidePopup();
  BookmarksTestUtils.close(window);
});

add_task(async function test_destructive_actions_enabled_for_normal_folders() {
  const { component } = await showBookmarks(window);
  const nestedList = await expandToolbarFolder(component.bookmarkList);
  const innerFolder = await BookmarksTestUtils.findBookmarkItemByGuid(
    nestedList,
    "folderEls",
    innerFolderGuid
  );
  const summary = innerFolder.querySelector("summary");

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  await openAndWaitForContextMenu(contextMenu, summary);

  Assert.ok(!editItem.disabled, "Edit is enabled on a non-root folder.");
  Assert.ok(!deleteItem.disabled, "Delete is enabled on a non-root folder.");
  Assert.ok(!cutItem.disabled, "Cut is enabled on a non-root folder.");

  contextMenu.hidePopup();
  BookmarksTestUtils.close(window);
});

add_task(async function test_drag_root_creates_symbolic_link() {
  const { component, contentWindow } = await showBookmarks(window);
  const menu = await PlacesUtils.promiseBookmarksTree(
    PlacesUtils.bookmarks.menuGuid
  );

  info("Drag Bookmarks Toolbar into the Menu folder.");
  const toolbarFolder = await getRootFolderEl(
    component,
    PlacesUtils.bookmarks.toolbarGuid
  );
  const menuFolder = await getRootFolderEl(
    component,
    PlacesUtils.bookmarks.menuGuid
  );
  const toolbarFolderHeader = toolbarFolder.querySelector("summary");
  const menuFolderHeader = menuFolder.querySelector("summary");

  const promiseAdded = waitForMenuBookmark();
  const rect = menuFolderHeader.getBoundingClientRect();
  EventUtils.synthesizeDrop(
    toolbarFolderHeader,
    menuFolderHeader,
    null,
    "move",
    contentWindow,
    contentWindow,
    {
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      _domDispatchOnly: true,
    }
  );
  const link = await promiseAdded;

  const toolbarInfo = await PlacesUtils.bookmarks.fetch(
    PlacesUtils.bookmarks.toolbarGuid
  );
  Assert.equal(
    toolbarInfo.parentGuid,
    PlacesUtils.bookmarks.rootGuid,
    "Bookmarks Toolbar is still under the root (not moved)."
  );
  Assert.equal(
    (await PlacesUtils.promiseBookmarksTree(menu.guid)).children.length,
    menu.children.length + 1,
    "Menu gained exactly one child (the symbolic link)."
  );

  checkPlaceUrlForBookmark(link, PlacesUtils.bookmarks.toolbarGuid);
  await PlacesUtils.bookmarks.remove(link.guid);
  BookmarksTestUtils.close(window);
});

add_task(async function test_copy_paste_root_creates_symbolic_link() {
  const { toolbarGuid, mobileGuid } = PlacesUtils.bookmarks;
  // The mobile root is only shown when it contains local bookmarks.
  const mobileBookmark = await addBookmark({ parentGuid: mobileGuid });
  try {
    const { component } = await showBookmarks(window);
    for (const guid of [toolbarGuid, mobileGuid]) {
      const source = await getRootFolderEl(component, guid);
      await activateContextMenuItem(
        source.querySelector("summary"),
        "firefoxview-bookmarks-context-copy"
      );

      const target = await getBookmarkRow(component.bookmarkList, menuBookmark);
      const added = waitForMenuBookmark();
      await activateContextMenuItem(
        target.mainEl,
        "firefoxview-bookmarks-context-paste"
      );
      const link = await added;
      checkPlaceUrlForBookmark(link, guid);
      await PlacesUtils.bookmarks.remove(link.guid);
    }

    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(mobileBookmark.guid))?.parentGuid,
      mobileGuid,
      "Removing the shortcut leaves the mobile bookmark in its original folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUIUtils.clearBookmarkClipboard();
    await PlacesUtils.bookmarks.remove(mobileBookmark.guid);
  }
});

add_task(async function test_shortcut_to_own_root_stops_at_the_shortcut() {
  const { toolbarGuid } = PlacesUtils.bookmarks;
  const shortcut = await addBookmark({ url: `place:parent=${toolbarGuid}` });
  try {
    const { component } = await showBookmarks(window);
    const list = await expandToolbarFolder(component.bookmarkList);
    await BookmarksTestUtils.findBookmarkItemByGuid(
      list,
      "folderEls",
      shortcut.guid
    );
    const item = list.tabItems.find(node => node.guid === shortcut.guid);
    Assert.deepEqual(
      item.children,
      [],
      "The shortcut does not expand the toolbar inside itself"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(shortcut.guid);
  }
});
