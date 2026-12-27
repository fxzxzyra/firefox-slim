/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Restoring a closed window restores its pinned tabs and sidebar state. The
 * restored tab strip must still switch between vertical and horizontal tabs.
 */

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.animation.enabled", false],
      [VERTICAL_TABS_PREF, true],
    ],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
});

add_task(async function test_toggle_tabstrip_in_restored_last_window() {
  // Give SessionStore a closed window with a pinned tab to restore from.
  const win = await BrowserTestUtils.openNewBrowserWindow();
  await SidebarTestUtils.waitForTabstripOrientation(win, "vertical");
  const pinnedTab = BrowserTestUtils.addTab(win.gBrowser, "about:robots");
  await BrowserTestUtils.browserLoaded(pinnedTab.linkedBrowser);
  win.gBrowser.pinTab(pinnedTab);
  await BrowserTestUtils.closeWindow(win);
  Assert.greater(
    SessionStore.getClosedWindowCount(),
    0,
    "The closed window was saved."
  );

  const restoredWin = SessionStore.undoCloseWindow(0);
  try {
    await BrowserTestUtils.waitForEvent(restoredWin, "SSWindowStateReady");
    await SidebarTestUtils.waitForInitialized(restoredWin);
    Assert.ok(
      restoredWin.gBrowser.tabs.some(tab => tab.pinned),
      "The closed window's pinned tab was restored into the new window."
    );

    await SpecialPowers.pushPrefEnv({ set: [[VERTICAL_TABS_PREF, false]] });
    await SidebarTestUtils.waitForTabstripOrientation(
      restoredWin,
      "horizontal"
    );
    Assert.ok(
      restoredWin.document
        .getElementById("TabsToolbar")
        .contains(restoredWin.gBrowser.tabContainer),
      "Tab strip moved into the horizontal tabs toolbar."
    );
    Assert.ok(
      !restoredWin.document
        .getElementById(CustomizableUI.AREA_VERTICAL_TABSTRIP)
        .hasAttribute("visible"),
      "Vertical tabs toolbar is no longer visible."
    );
  } finally {
    await BrowserTestUtils.closeWindow(restoredWin);
  }

  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
});
