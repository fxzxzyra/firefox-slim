/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_appMenu_mainView() {
  let mainViewID = "appMenu-mainView";
  const mainView = PanelMultiView.getViewNode(document, mainViewID);

  let shownPromise = BrowserTestUtils.waitForEvent(mainView, "ViewShown");
  // Should still open the panel when Ctrl key is pressed.
  EventUtils.synthesizeMouseAtCenter(PanelUI.menuButton, { ctrlKey: true });
  await shownPromise;
  ok(true, "Main menu shown after button pressed");

  // Close the main panel.
  let hiddenPromise = BrowserTestUtils.waitForEvent(document, "popuphidden");
  mainView.closest("panel").hidePopup();
  await hiddenPromise;
});

add_task(async function test_appMenu_historyView() {
  CustomizableUI.addWidgetToArea("history-panelmenu", "nav-bar");
  const button = document.getElementById("history-panelmenu");
  await waitForElementShown(button);

  // Should still open the panel when Ctrl key is pressed.
  EventUtils.synthesizeMouseAtCenter(button, { ctrlKey: true });
  const historyView = document.getElementById("PanelUI-history");
  let shownPromise = BrowserTestUtils.waitForEvent(historyView, "ViewShown");
  await shownPromise;
  ok(true, "History menu shown after button pressed");

  // Close the History panel.
  let hiddenPromise = BrowserTestUtils.waitForEvent(document, "popuphidden");
  historyView.closest("panel").hidePopup();
  await hiddenPromise;
});
