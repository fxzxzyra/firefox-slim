/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

function onPopupEvent(popup, evt) {
  let fullEvent = "popup" + evt;
  return BrowserTestUtils.waitForEvent(popup, fullEvent, false, e => {
    return e.target == popup;
  });
}

add_task(async function test_bookmarks_menu() {
  CustomizableUI.addWidgetToArea(
    "bookmarks-menu-button",
    CustomizableUI.AREA_NAVBAR,
    4
  );

  const button = document.getElementById("bookmarks-menu-button");
  const popup = document.getElementById("BMB_bookmarksPopup");

  let shownPromise = onPopupEvent(popup, "shown");
  EventUtils.synthesizeMouseAtCenter(button, { ctrlKey: true });
  await shownPromise;
  ok(true, "Bookmarks menu shown after button pressed");

  // Close bookmarks popup.
  let hiddenPromise = onPopupEvent(popup, "hidden");
  popup.hidePopup();
  await hiddenPromise;

  CustomizableUI.reset();
});
