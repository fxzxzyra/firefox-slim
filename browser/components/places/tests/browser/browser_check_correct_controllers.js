/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

add_setup(async () => {
  // Ensure all bookmarks cleared before the test starts.
  await PlacesUtils.bookmarks.eraseEverything();
});

add_task(async function test() {
  let bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Plain Bob",
    url: "https://example.com",
  });

  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.remove(bookmark);
  });

  const toolbar = document.getElementById("PersonalToolbar");
  const wasCollapsed = toolbar.collapsed;
  await promiseSetToolbarVisibility(toolbar, true);
  const { component, contentWindow } =
    await BookmarksTestUtils.showBookmarks(window);
  registerCleanupFunction(async () => {
    BookmarksTestUtils.close(window);
    await promiseSetToolbarVisibility(toolbar, !wasCollapsed);
  });
  const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
  row.focus();
  await SimpleTest.promiseClipboardChange(bookmark.url.href, () =>
    EventUtils.synthesizeKey("c", { accelKey: true }, contentWindow)
  );

  // Open the context menu for a toolbar item, and check if the toolbar's
  // controller is returned.
  let toolbarItems = document.getElementById("PlacesToolbarItems");
  // Ensure the toolbar has displayed the bookmark. This might be async, so
  // wait a little if necessary.
  await TestUtils.waitForCondition(
    () => toolbarItems.children.length == 1,
    "Should have only one item on the toolbar"
  );

  let placesContext = document.getElementById("placesContext");
  let popupShownPromise = BrowserTestUtils.waitForEvent(
    placesContext,
    "popupshown"
  );
  EventUtils.synthesizeMouse(
    toolbarItems.children[0],
    4,
    4,
    { type: "contextmenu", button: 2 },
    window
  );
  await popupShownPromise;

  const controller = PlacesUIUtils.getControllerForCommand(
    window,
    "placesCmd_copy"
  );
  let toolbarController = document
    .getElementById("PlacesToolbar")
    .controllers.getControllerForCommand("placesCmd_copy");
  Assert.equal(
    controller,
    toolbarController,
    "the toolbar controller was returned"
  );

  let popupHiddenPromise = BrowserTestUtils.waitForEvent(
    placesContext,
    "popuphidden"
  );
  placesContext.hidePopup();
  await popupHiddenPromise;

  row.focus();
  await SimpleTest.promiseClipboardChange(bookmark.url.href, () =>
    EventUtils.synthesizeKey("c", { accelKey: true }, contentWindow)
  );
  Assert.ok(
    component.isConnected,
    "Returning from a toolbar menu preserves the management document"
  );
});
