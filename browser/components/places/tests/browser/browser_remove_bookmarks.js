/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/**
 *  Test removing bookmarks from the Bookmarks Toolbar and management page.
 */

const TEST_URL = "about:mozilla";

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();

  let toolbar = document.getElementById("PersonalToolbar");
  let wasCollapsed = toolbar.collapsed;

  // Uncollapse the personal toolbar if needed.
  if (wasCollapsed) {
    await promiseSetToolbarVisibility(toolbar, true);
  }

  registerCleanupFunction(async () => {
    // Collapse the personal toolbar if needed.
    if (wasCollapsed) {
      await promiseSetToolbarVisibility(toolbar, false);
    }
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function test_remove_bookmark_from_toolbar() {
  let toolbarBookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Bookmark Title",
    url: TEST_URL,
  });

  let toolbarNode = getToolbarNodeForItemGuid(toolbarBookmark.guid);

  let contextMenu = document.getElementById("placesContext");
  let popupShownPromise = BrowserTestUtils.waitForEvent(
    contextMenu,
    "popupshown"
  );

  EventUtils.synthesizeMouseAtCenter(toolbarNode, {
    button: 2,
    type: "contextmenu",
  });
  await popupShownPromise;

  let contextMenuDeleteBookmark = document.getElementById(
    "placesContext_deleteBookmark"
  );

  let removePromise = PlacesTestUtils.waitForNotification(
    "bookmark-removed",
    events => events.some(event => event.url == TEST_URL)
  );

  contextMenu.activateItem(contextMenuDeleteBookmark, {});

  await removePromise;

  Assert.equal(
    await PlacesUtils.bookmarks.fetch({ url: TEST_URL }),
    null,
    "Should have removed the bookmark from the database"
  );
});

add_task(async function test_remove_bookmark_from_management() {
  const folder = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Removal fixtures",
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
  });
  const bookmarks = await PlacesUtils.bookmarks.insertTree({
    guid: folder.guid,
    children: [1, 2, 3].map(index => ({
      title: `Fixture ${index}`,
      url: `https://example.com/remove-${index}`,
    })),
  });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    const row = await BookmarksTestUtils.revealItem(
      component,
      bookmarks[0].guid
    );
    const previousUndoEntry = PlacesTransactions.topUndoEntry;
    await activateManagementBookmarkMenuItem(
      component,
      row,
      "firefoxview-bookmarks-context-delete-bookmark"
    );
    await TestUtils.waitForCondition(
      () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
      "The removal finishes"
    );
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(bookmarks[0].guid),
      null,
      "The selected bookmark is removed from Places"
    );
    await TestUtils.waitForCondition(
      () =>
        !component
          .getNodesInOrder()
          .some(node => node.item.guid === bookmarks[0].guid),
      "The removed bookmark disappears from the management tree"
    );
    const contents = await PlacesUtils.promiseBookmarksTree(folder.guid);
    Assert.deepEqual(
      contents.children.map(item => item.guid),
      bookmarks.slice(1).map(item => item.guid),
      "The other bookmarks remain in their original order"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});

add_task(
  async function test_remove_selected_ancestor_and_descendant_is_undoable() {
    const folder = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      title: "Selected removal ancestor",
    });
    const nested = await PlacesUtils.bookmarks.insert({
      parentGuid: folder.guid,
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      title: "Intermediate removal fixture",
    });
    const bookmark = await PlacesUtils.bookmarks.insert({
      parentGuid: nested.guid,
      url: "https://example.com/remove-selected-descendant",
    });
    try {
      const { component, contentWindow } =
        await BookmarksTestUtils.showBookmarks(window);
      const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
      const summary = component
        .getNodesInOrder()
        .find(node => node.item.guid === folder.guid).domNode;
      EventUtils.synthesizeMouseAtCenter(
        summary,
        { accelKey: true },
        contentWindow
      );
      await TestUtils.waitForCondition(
        () => summary.getAttribute("aria-selected") === "true",
        "The ancestor joins the descendant selection"
      );
      const previousUndoEntry = PlacesTransactions.topUndoEntry;
      await activateManagementBookmarkMenuItem(
        component,
        row,
        "firefoxview-bookmarks-context-delete-bookmark"
      );
      await TestUtils.waitForCondition(
        () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
        "The selected subtree removal finishes"
      );
      Assert.equal(
        await PlacesUtils.bookmarks.fetch(folder.guid),
        null,
        "The selected ancestor is removed"
      );
      Assert.equal(
        await PlacesUtils.bookmarks.fetch(bookmark.guid),
        null,
        "Its descendant is removed with the subtree"
      );
      await PlacesTransactions.undo();
      const restored = await PlacesUtils.promiseBookmarksTree(folder.guid);
      Assert.equal(
        restored.children.length,
        1,
        "Undo restores one intermediate folder"
      );
      Assert.equal(
        restored.children[0].guid,
        nested.guid,
        "Undo restores the intermediate identity"
      );
      Assert.equal(
        restored.children[0].children.length,
        1,
        "Undo restores the descendant once"
      );
      Assert.equal(
        restored.children[0].children[0].guid,
        bookmark.guid,
        "Undo preserves descendant identity and hierarchy"
      );
    } finally {
      BookmarksTestUtils.close(window);
      if (await PlacesUtils.bookmarks.fetch(folder.guid)) {
        await PlacesUtils.bookmarks.remove(folder.guid);
      }
    }
  }
);
