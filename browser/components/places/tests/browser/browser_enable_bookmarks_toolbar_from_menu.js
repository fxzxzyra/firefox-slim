/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

/**
 * Test that the Bookmarks Toolbar can be enabled from the app menu bookmarks view.
 */

// Cleanup.
registerCleanupFunction(async () => {
  CustomizableUI.setToolbarVisibility("PersonalToolbar", false);
});

async function selectAppMenuView(buttonId, viewId) {
  let btn;
  await TestUtils.waitForCondition(
    () => {
      btn = document.getElementById(buttonId);
      return btn;
    },
    "Should have the " + buttonId + " button"
  );
  let view = PanelMultiView.getViewNode(document, viewId);
  let viewPromise = BrowserTestUtils.waitForEvent(view, "ViewShown");
  btn.click();
  await viewPromise;
}

async function openBookmarkingPanelInAppMenu() {
  await selectAppMenuView("PanelUI-menu-button", "appMenu-mainView");
  await selectAppMenuView("appMenu-bookmarks-button", "PanelUI-bookmarks");
}

add_task(async function test_enable_toolbar() {
  await openBookmarkingPanelInAppMenu();
  let toolbar = document.getElementById("PersonalToolbar");
  Assert.ok(toolbar.collapsed, "Bookmarks Toolbar is hidden");

  let viewBookmarksToolbarBtn;
  await TestUtils.waitForCondition(() => {
    viewBookmarksToolbarBtn = document.getElementById(
      "panelMenu_viewBookmarksToolbar"
    );
    return viewBookmarksToolbarBtn;
  }, "Should have the 'View Bookmarks Toolbar' button.");
  viewBookmarksToolbarBtn.click();
  await TestUtils.waitForCondition(
    () => !toolbar.collapsed,
    "Should have the Bookmarks Toolbar enabled."
  );
  Assert.ok(!toolbar.collapsed, "Bookmarks Toolbar is enabled");
});
