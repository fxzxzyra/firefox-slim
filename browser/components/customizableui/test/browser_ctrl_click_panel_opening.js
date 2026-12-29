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
  ok(BrowserTestUtils.isVisible(mainView), "Ctrl-click opens the main menu");

  // Close the main panel.
  let hiddenPromise = BrowserTestUtils.waitForEvent(document, "popuphidden");
  mainView.closest("panel").hidePopup();
  await hiddenPromise;
});

add_task(async function test_appMenu_historyView() {
  CustomizableUI.addWidgetToArea("history-panelmenu", "nav-bar");
  const button = document.getElementById("history-panelmenu");
  registerCleanupFunction(() => {
    CustomizableUI.removeWidgetFromArea("history-panelmenu");
  });
  await waitForElementShown(button);

  const historyView = PanelMultiView.getViewNode(document, "PanelUI-history");
  const shown = BrowserTestUtils.waitForEvent(historyView, "ViewShown");
  EventUtils.synthesizeMouseAtCenter(button, { ctrlKey: true });
  await shown;
  ok(BrowserTestUtils.isVisible(historyView), "Ctrl-click opens History");

  // Close the History panel.
  let hiddenPromise = BrowserTestUtils.waitForEvent(document, "popuphidden");
  historyView.closest("panel").hidePopup();
  await hiddenPromise;
});
