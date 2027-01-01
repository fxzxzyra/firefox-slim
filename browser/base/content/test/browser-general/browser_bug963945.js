/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * This test ensures the about:addons tab is only
 * opened one time when in private browsing.
 */

add_task(async function test_private_addons_tab_reuse() {
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  try {
    let { gBrowser } = win;
    let original = gBrowser.selectedTab;
    let addons = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      "about:addons"
    );
    let count = gBrowser.tabs.length;
    await BrowserTestUtils.switchTab(gBrowser, original);
    await promiseWaitForFocus(win);

    await BrowserTestUtils.switchTab(gBrowser, () => {
      EventUtils.synthesizeKey("f", { shiftKey: true, accelKey: true }, win);
    });

    is(
      gBrowser.selectedTab,
      addons,
      "The shortcut returns to the existing add-ons tab"
    );
    is(gBrowser.tabs.length, count, "No duplicate tab opened");
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
