/**
 * Tests that the title of a bookmark can be changed from the bookmark star, toolbar, and management page.
 */
"use strict";

const TEST_URL = "about:buildconfig";
const titleAfterFirstUpdate = "BookmarkStar title";

add_setup(async function () {
  await ensureBookmarksToolbarIsVisibleAndPopulated();
});

add_task(async function test_change_title_from_BookmarkStar() {
  let originalBm = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: TEST_URL,
    title: "Before Edit",
  });

  const win = await BrowserTestUtils.openNewBrowserWindow();
  let tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser: win.gBrowser,
    opening: TEST_URL,
    waitForStateStop: true,
  });

  registerCleanupFunction(async () => {
    BrowserTestUtils.removeTab(tab);
    await BrowserTestUtils.closeWindow(win);
  });

  win.StarUI._createPanelIfNeeded();
  let bookmarkPanel = win.document.getElementById("editBookmarkPanel");
  let shownPromise = promisePopupShown(bookmarkPanel);

  let bookmarkStar = win.BookmarkingUI.star;
  bookmarkStar.click();

  await shownPromise;

  await TestUtils.waitForCondition(
    () =>
      win.document.getElementById("editBMPanel_namePicker").value ===
      originalBm.title,
    "The bookmark editor displays the saved title"
  );

  let promiseNotification = PlacesTestUtils.waitForNotification(
    "bookmark-title-changed",
    events => events.some(e => e.title === titleAfterFirstUpdate)
  );

  // Update the bookmark's title.
  await fillBookmarkTextField(
    "editBMPanel_namePicker",
    titleAfterFirstUpdate,
    win
  );

  let doneButton = win.document.getElementById("editBookmarkPanelDoneButton");
  doneButton.click();
  await promiseNotification;

  let updatedBm = await PlacesUtils.bookmarks.fetch(originalBm.guid);
  Assert.equal(
    updatedBm.title,
    titleAfterFirstUpdate,
    "Should have updated the bookmark title in the database"
  );
  await PlacesUtils.bookmarks.remove(originalBm.guid);
});

add_task(async function test_change_title_from_Toolbar() {
  let toolbarBookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: titleAfterFirstUpdate,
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
      // Ensure the dialog has initialized.
      await TestUtils.waitForCondition(() => dialogWin.document.title);

      let namepicker = dialogWin.document.getElementById(
        "editBMPanel_namePicker"
      );

      Assert.equal(
        namepicker.value,
        titleAfterFirstUpdate,
        "Name field is correct before update."
      );

      let promiseTitleChange = PlacesTestUtils.waitForNotification(
        "bookmark-title-changed",
        events => events.some(e => e.title === "Toolbar title")
      );

      // Update the bookmark's title.
      fillBookmarkTextField(
        "editBMPanel_namePicker",
        "Toolbar title",
        dialogWin,
        false
      );

      // Confirm and close the dialog.
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
      await promiseTitleChange;

      let updatedBm = await PlacesUtils.bookmarks.fetch(toolbarBookmark.guid);
      Assert.equal(
        updatedBm.title,
        "Toolbar title",
        "Should have updated the bookmark title in the database"
      );
    }
  );
});

add_task(async function test_change_title_from_management() {
  const bookmark = await PlacesUtils.bookmarks.fetch({ url: TEST_URL });
  await withManagementBookmarkEditDialog(
    bookmark.guid,
    false,
    async dialogWin => {
      const namePicker = dialogWin.document.getElementById(
        "editBMPanel_namePicker"
      );
      Assert.equal(
        namePicker.value,
        bookmark.title,
        "The editor displays the saved title"
      );
      fillBookmarkTextField(
        "editBMPanel_namePicker",
        "Management title fixture",
        dialogWin,
        false
      );
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
    }
  );
  const updated = await PlacesUtils.bookmarks.fetch(bookmark.guid);
  Assert.equal(
    updated.title,
    "Management title fixture",
    "Editing from the management menu saves the title"
  );
});

add_task(async function test_rename_virtual_tag_from_management() {
  const tag = "Rename virtual tag fixture";
  const renamedTag = "Renamed virtual tag fixture";
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Tag rename bookmark",
    url: "https://example.com/tag-rename-management",
  });
  PlacesUtils.tagging.tagURI(bookmark.url.URI, [tag]);
  const tags = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Rename tags root",
    url: `place:type=${Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT}`,
  });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    const tagElement = await getManagementTagElement(component, tags.guid, tag);
    await withBookmarksDialog(
      false,
      () =>
        activateManagementBookmarkMenuItem(
          component,
          tagElement.querySelector("summary"),
          "firefoxview-bookmarks-context-edit-bookmark"
        ),
      async dialogWin => {
        Assert.equal(
          dialogWin.document.getElementById("editBMPanel_namePicker").value,
          tag,
          "The tag editor displays the tag being renamed"
        );
        fillBookmarkTextField(
          "editBMPanel_namePicker",
          renamedTag,
          dialogWin,
          false
        );
        EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
      }
    );
    Assert.deepEqual(
      PlacesUtils.tagging.getTagsForURI(bookmark.url.URI),
      [renamedTag],
      "Renaming a virtual tag changes the bookmark's tag"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(bookmark.guid)).title,
      bookmark.title,
      "Renaming a tag preserves bookmark data"
    );
    await PlacesTransactions.undo();
    Assert.deepEqual(
      PlacesUtils.tagging.getTagsForURI(bookmark.url.URI),
      [tag],
      "Undo restores the original tag"
    );
    await PlacesTransactions.redo();
    Assert.deepEqual(
      PlacesUtils.tagging.getTagsForURI(bookmark.url.URI),
      [renamedTag],
      "Redo reapplies the tag rename"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUtils.tagging.untagURI(bookmark.url.URI, [tag, renamedTag]);
    await PlacesUtils.bookmarks.remove([tags.guid, bookmark.guid]);
  }
});
