/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

/**
 * Test that the bookmark location (url) can be changed from the toolbar and the management page.
 */
"use strict";

const TEST_URL = "about:buildconfig";
const TEST_URL2 = "about:credits";
const TEST_URL3 = "about:config";

add_setup(async function () {
  await ensureBookmarksToolbarIsVisibleAndPopulated();
});

add_task(async function test_change_location_from_Toolbar() {
  let toolbarBookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "",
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
      placesContext.activateItem(properties);
    },
    async function test(dialogWin) {
      // Check the initial location.
      let locationPicker = dialogWin.document.getElementById(
        "editBMPanel_locationField"
      );
      Assert.equal(
        locationPicker.value,
        TEST_URL,
        "EditBookmark: The current location is the expected one."
      );

      // To check whether the lastModified field will be updated correctly.
      let { lastModified } = await PlacesUtils.bookmarks.fetch(
        toolbarBookmark.guid
      );

      // Update the "location" field.
      fillBookmarkTextField(
        "editBMPanel_locationField",
        TEST_URL2,
        dialogWin,
        false
      );

      locationPicker.blur();

      Assert.equal(
        locationPicker.value,
        TEST_URL2,
        "EditBookmark: The changed location is the expected one."
      );

      locationPicker.focus();
      // Confirm and close the dialog.
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);

      await TestUtils.waitForCondition(
        async () =>
          (await PlacesUtils.bookmarks.fetch(toolbarBookmark.guid))
            .lastModified > lastModified,
        "EditBookmark: The lastModified will be greater than before updating."
      );
    }
  );

  let updatedBm = await PlacesUtils.bookmarks.fetch(toolbarBookmark.guid);
  Assert.equal(
    updatedBm.url.href,
    TEST_URL2,
    "EditBookmark: Should have updated the bookmark location in the database."
  );
});

add_task(async function test_change_location_from_management() {
  const bookmark = await PlacesUtils.bookmarks.fetch({ url: TEST_URL2 });
  await withManagementBookmarkEditDialog(
    bookmark.guid,
    false,
    async dialogWin => {
      const locationPicker = dialogWin.document.getElementById(
        "editBMPanel_locationField"
      );
      Assert.equal(
        locationPicker.value,
        TEST_URL2,
        "The editor displays the saved URL"
      );
      fillBookmarkTextField(
        "editBMPanel_locationField",
        TEST_URL3,
        dialogWin,
        false
      );
      EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
    }
  );
  const updated = await PlacesUtils.bookmarks.fetch(bookmark.guid);
  Assert.equal(
    updated.url.href,
    TEST_URL3,
    "Editing from the management menu saves the URL"
  );
  Assert.greater(
    updated.lastModified,
    bookmark.lastModified,
    "Saving the URL updates the modification time"
  );
});
