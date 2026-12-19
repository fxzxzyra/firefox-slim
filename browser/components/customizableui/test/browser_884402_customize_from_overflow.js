"use strict";

var overflowPanel, originalWindowWidth;

add_setup(function () {
  overflowPanel = document.getElementById("widget-overflow");
  originalWindowWidth = ensureToolbarOverflow(window);
});

registerCleanupFunction(function () {
  overflowPanel.removeAttribute("animate");
  window.resizeTo(originalWindowWidth, window.outerHeight);
  let navbar = document.getElementById(CustomizableUI.AREA_NAVBAR);
  return TestUtils.waitForCondition(() => !navbar.hasAttribute("overflowing"));
});

// Right-click on an item within the overflow panel should
// show a context menu with options to move it.
add_task(async function () {
  overflowPanel.setAttribute("animate", "false");
  let historyButton = document.getElementById("history-panelmenu");

  let navbar = document.getElementById(CustomizableUI.AREA_NAVBAR);
  ok(
    !navbar.hasAttribute("overflowing"),
    "Should start with a non-overflowing toolbar."
  );
  window.resizeTo(kForceOverflowWidthPx, window.outerHeight);

  await TestUtils.waitForCondition(() => navbar.hasAttribute("overflowing"));
  ok(navbar.hasAttribute("overflowing"), "Should have an overflowing toolbar.");

  let chevron = document.getElementById("nav-bar-overflow-button");
  let shownPanelPromise = promisePanelElementShown(window, overflowPanel);
  chevron.click();
  await shownPanelPromise;

  let contextMenu = document.getElementById(
    "customizationPanelItemContextMenu"
  );
  let shownContextPromise = popupShown(contextMenu);
  ok(historyButton, "history-panelmenu was found");
  is(
    historyButton.getAttribute("overflowedItem"),
    "true",
    "History button is overflowing"
  );
  EventUtils.synthesizeMouseAtCenter(historyButton, {
    type: "contextmenu",
    button: 2,
  });
  await shownContextPromise;

  is(
    overflowPanel.state,
    "open",
    "The widget overflow panel should still be open."
  );

  let expectedEntries = [
    [".customize-context-moveToPanel", true],
    [".customize-context-removeFromPanel", true],
    ["---"],
    [".viewCustomizeToolbar", true],
  ];
  checkContextMenu(contextMenu, expectedEntries);

  let hiddenContextPromise = popupHidden(contextMenu);
  let hiddenPromise = promisePanelElementHidden(window, overflowPanel);
  let moveToPanel = contextMenu.querySelector(".customize-context-moveToPanel");
  if (moveToPanel) {
    contextMenu.activateItem(moveToPanel);
  } else {
    contextMenu.hidePopup();
  }
  await hiddenContextPromise;
  await hiddenPromise;

  let historyButtonPlacement =
    CustomizableUI.getPlacementOfWidget("history-panelmenu");
  ok(historyButtonPlacement, "History button should still have a placement");
  is(
    historyButtonPlacement && historyButtonPlacement.area,
    CustomizableUI.AREA_FIXED_OVERFLOW_PANEL,
    "History button should be pinned now"
  );
  CustomizableUI.reset();
  ensureToolbarOverflow(window, false);

  // In some cases, it can take a tick for the navbar to overflow again. Wait for it:
  await TestUtils.waitForCondition(() =>
    historyButton.hasAttribute("overflowedItem")
  );
  ok(navbar.hasAttribute("overflowing"), "Should have an overflowing toolbar.");

  historyButtonPlacement =
    CustomizableUI.getPlacementOfWidget("history-panelmenu");
  ok(historyButtonPlacement, "History button should still have a placement");
  is(
    historyButtonPlacement && historyButtonPlacement.area,
    "nav-bar",
    "History button should be back in the navbar now"
  );

  is(
    historyButton.getAttribute("overflowedItem"),
    "true",
    "History button should still be overflowed"
  );
});
