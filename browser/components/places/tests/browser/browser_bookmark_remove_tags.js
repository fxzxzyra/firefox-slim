/**
 * Tests that the bookmark tags can be removed from the bookmark star, toolbar and management page.
 */
"use strict";

const TEST_URL = "about:buildconfig";
const TEST_URI = Services.io.newURI(TEST_URL);
const TEST_TAG = "tag";

// Setup.
add_setup(async function () {
  let toolbar = document.getElementById("PersonalToolbar");
  let wasCollapsed = toolbar.collapsed;

  // Uncollapse the personal toolbar if needed.
  if (wasCollapsed) {
    await promiseSetToolbarVisibility(toolbar, true);
  }

  // Cleanup.
  registerCleanupFunction(async () => {
    // Collapse the personal toolbar if needed.
    if (wasCollapsed) {
      await promiseSetToolbarVisibility(toolbar, false);
    }
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function test_remove_tags_from_BookmarkStar() {
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: TEST_URL,
    title: TEST_URL,
  });
  PlacesUtils.tagging.tagURI(TEST_URI, ["tag1", "tag2", "tag3", "tag4"]);

  let tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TEST_URL,
    waitForStateStop: true,
  });

  registerCleanupFunction(async () => {
    BrowserTestUtils.removeTab(tab);
  });

  StarUI._createPanelIfNeeded();
  await clickBookmarkStar();

  Assert.equal(
    document.getElementById("editBMPanel_tagsField").value,
    "tag1, tag2, tag3, tag4",
    "The star editor loads the bookmark's tags"
  );

  let promiseTagsChange = PlacesTestUtils.waitForNotification(
    "bookmark-tags-changed"
  );

  // Update the "tags" field.
  fillBookmarkTextField("editBMPanel_tagsField", "tag1, tag2, tag3", window);
  let tagspicker = document.getElementById("editBMPanel_tagsField");
  await TestUtils.waitForCondition(
    () => tagspicker.value === "tag1, tag2, tag3",
    "Tags are correct after update."
  );

  let doneButton = document.getElementById("editBookmarkPanelDoneButton");
  doneButton.click();
  await promiseTagsChange;

  let tags = PlacesUtils.tagging.getTagsForURI(TEST_URI);
  Assert.deepEqual(
    tags,
    ["tag1", "tag2", "tag3"],
    "Should have updated the bookmark tags in the database."
  );
});

add_task(async function test_remove_tags_from_Toolbar() {
  let toolbarBookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: TEST_URL,
    url: TEST_URL,
  });

  let toolbarNode = getToolbarNodeForItemGuid(toolbarBookmark.guid);

  await withBookmarksDialog(
    false,
    async function openPropertiesDialog() {
      let placesContext = document.getElementById("placesContext");
      let promisePopup = BrowserTestUtils.waitForEvent(
        placesContext,
        "popupshown"
      );
      EventUtils.synthesizeMouseAtCenter(toolbarNode, {
        button: 2,
        type: "contextmenu",
      });
      await promisePopup;

      let properties = document.getElementById(
        "placesContext_show_bookmark:info"
      );
      placesContext.activateItem(properties, {});
    },
    async function test(dialogWin) {
      let tagspicker = dialogWin.document.getElementById(
        "editBMPanel_tagsField"
      );
      Assert.equal(
        tagspicker.value,
        "tag1, tag2, tag3",
        "Tags are correct before update."
      );

      let promiseTagsChange = PlacesTestUtils.waitForNotification(
        "bookmark-tags-changed"
      );

      // Update the "tags" field.
      fillBookmarkTextField(
        "editBMPanel_tagsField",
        "tag1, tag2",
        dialogWin,
        false
      );
      await TestUtils.waitForCondition(
        () => tagspicker.value === "tag1, tag2",
        "Tags are correct after update."
      );

      // Confirm and close the dialog.
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
      await promiseTagsChange;

      let tags = PlacesUtils.tagging.getTagsForURI(TEST_URI);
      Assert.deepEqual(
        tags,
        ["tag1", "tag2"],
        "Should have updated the bookmark tags in the database."
      );
    }
  );
});

add_task(async function test_remove_tags_from_management() {
  const bookmark = await PlacesUtils.bookmarks.fetch({ url: TEST_URL });
  await withManagementBookmarkEditDialog(
    bookmark.guid,
    false,
    async dialogWin => {
      const tagsPicker = dialogWin.document.getElementById(
        "editBMPanel_tagsField"
      );
      Assert.equal(
        tagsPicker.value,
        "tag1, tag2",
        "The editor loads existing tags"
      );
      fillBookmarkTextField("editBMPanel_tagsField", "tag1", dialogWin, false);
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
    }
  );
  Assert.deepEqual(
    PlacesUtils.tagging.getTagsForURI(TEST_URI),
    ["tag1"],
    "Editing tags from management removes only the requested tag"
  );
});

add_task(async function test_remove_tag_membership_from_query() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: TEST_URL,
    title: "Tag membership fixture",
  });
  const pasteSource = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Tag paste fixture",
    url: "https://example.com/tag-paste-fixture",
  });
  const otherTag = "preserved-membership-fixture";
  PlacesUtils.tagging.tagURI(TEST_URI, [TEST_TAG, otherTag]);
  const savedQuery = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Tag query fixture",
    url: `place:tag=${TEST_TAG}`,
  });
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const toolbar = await BookmarksTestUtils.openToolbarFolder(
      component.bookmarkList
    );
    const list = toolbar.querySelector("bookmark-list");
    const folder = await BookmarksTestUtils.findBookmarkItemByGuid(
      list,
      "folderEls",
      savedQuery.guid
    );
    await BookmarksTestUtils.openFolder(folder);
    const queryList = folder.querySelector("bookmark-list");
    const row = await BrowserTestUtils.waitForMutationCondition(
      queryList.shadowRoot,
      { childList: true, subtree: true },
      () => [...queryList.rowEls].find(item => item.guid === bookmark.guid)
    );
    const menu = document.getElementById(component.contextMenuId);
    const shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
    EventUtils.synthesizeMouseAtCenter(
      row,
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    await shown;
    Assert.ok(
      document.getElementById("firefoxview-bookmarks-context-cut").disabled,
      "A tag membership cannot be cut as a bookmark"
    );
    const changed = PlacesTestUtils.waitForNotification(
      "bookmark-tags-changed"
    );
    const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.activateItem(
      document.getElementById("firefoxview-bookmarks-context-delete-bookmark")
    );
    await hidden;
    await changed;
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(bookmark.guid),
      "Removing tag membership preserves the bookmark"
    );
    let tags = PlacesUtils.tagging.getTagsForURI(TEST_URI);
    Assert.ok(!tags.includes(TEST_TAG), "The selected query's tag is removed");
    Assert.ok(tags.includes(otherTag), "Other tags remain intact");
    await PlacesTransactions.undo();
    tags = PlacesUtils.tagging.getTagsForURI(TEST_URI);
    Assert.ok(tags.includes(TEST_TAG), "Undo restores tag membership");
    Assert.ok(tags.includes(otherTag), "Undo preserves unrelated tags");

    const restoredRow = await TestUtils.waitForCondition(
      () =>
        component
          .getNodesInOrder()
          .find(
            node =>
              node.item.guid === bookmark.guid && node.item.tagName === TEST_TAG
          )?.domNode,
      "Undo restores the tagged row in the active query"
    );
    Cc["@mozilla.org/widget/clipboardhelper;1"]
      .getService(Ci.nsIClipboardHelper)
      .copyString(pasteSource.url.href);
    const menuShown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
    EventUtils.synthesizeMouseAtCenter(
      restoredRow,
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    await menuShown;
    const tagged = PlacesTestUtils.waitForNotification("bookmark-tags-changed");
    const menuHidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.activateItem(
      document.getElementById("firefoxview-bookmarks-context-paste")
    );
    await menuHidden;
    await tagged;
    Assert.ok(
      PlacesUtils.tagging.getTagsForURI(pasteSource.url.URI).includes(TEST_TAG),
      "Pasting into a tag query adds its tag"
    );
    const pastedBookmarks = [];
    await PlacesUtils.bookmarks.fetch({ url: pasteSource.url }, item =>
      pastedBookmarks.push(item)
    );
    Assert.equal(
      pastedBookmarks.length,
      1,
      "Tag paste does not duplicate the bookmark"
    );
    Assert.equal(
      pastedBookmarks[0].guid,
      pasteSource.guid,
      "Tag paste preserves the bookmark identity"
    );
    Assert.equal(
      pastedBookmarks[0].parentGuid,
      pasteSource.parentGuid,
      "Tag paste does not move the bookmark"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUtils.tagging.untagURI(TEST_URI, [TEST_TAG, otherTag]);
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    PlacesUtils.tagging.untagURI(pasteSource.url.URI, [TEST_TAG]);
    await PlacesUtils.bookmarks.remove([
      savedQuery.guid,
      bookmark.guid,
      pasteSource.guid,
    ]);
  }
});

add_task(
  async function test_remove_virtual_tag_preserves_bookmarks_and_other_tags() {
    const tag = "Remove virtual tag fixture";
    const retainedTag = "Retained tag fixture";
    const bookmarks = await PlacesUtils.bookmarks.insertTree({
      guid: PlacesUtils.bookmarks.toolbarGuid,
      children: [
        {
          title: "First tag removal fixture",
          url: "https://example.com/tag-remove-first",
        },
        {
          title: "Second tag removal fixture",
          url: "https://example.com/tag-remove-second",
        },
      ],
    });
    for (const bookmark of bookmarks) {
      PlacesUtils.tagging.tagURI(bookmark.url.URI, [tag, retainedTag]);
    }
    const tags = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      title: "Removal tags root",
      url: `place:type=${Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT}`,
    });
    try {
      const { component } = await BookmarksTestUtils.showBookmarks(window);
      const tagElement = await getManagementTagElement(
        component,
        tags.guid,
        tag
      );
      const previous = PlacesTransactions.topUndoEntry;
      await activateManagementBookmarkMenuItem(
        component,
        tagElement.querySelector("summary"),
        "firefoxview-bookmarks-context-delete-bookmark"
      );
      await TestUtils.waitForCondition(
        () => PlacesTransactions.topUndoEntry !== previous
      );
      for (const bookmark of bookmarks) {
        Assert.deepEqual(
          PlacesUtils.tagging.getTagsForURI(bookmark.url.URI),
          [retainedTag],
          "Removing a virtual tag preserves unrelated tags"
        );
        Assert.ok(
          await PlacesUtils.bookmarks.fetch(bookmark.guid),
          "The underlying bookmark survives tag removal"
        );
      }
      Assert.ok(
        await PlacesUtils.bookmarks.fetch(tags.guid),
        "The saved tags-root query survives removing a virtual child"
      );
      await PlacesTransactions.undo();
      for (const bookmark of bookmarks) {
        Assert.ok(
          PlacesUtils.tagging.getTagsForURI(bookmark.url.URI).includes(tag),
          "Undo restores membership for every bookmark"
        );
      }
      await PlacesTransactions.redo();
      for (const bookmark of bookmarks) {
        Assert.deepEqual(
          PlacesUtils.tagging.getTagsForURI(bookmark.url.URI),
          [retainedTag],
          "Redo removes only the selected tag"
        );
      }
    } finally {
      BookmarksTestUtils.close(window);
      for (const bookmark of bookmarks) {
        PlacesUtils.tagging.untagURI(bookmark.url.URI, [tag, retainedTag]);
      }
      await PlacesUtils.bookmarks.remove([
        tags.guid,
        ...bookmarks.map(bookmark => bookmark.guid),
      ]);
    }
  }
);
