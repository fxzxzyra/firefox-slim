/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(3);

add_task(async function test_with_different_pref_states() {
  for (const visibility of ["newtab", "always", "never"]) {
    await SpecialPowers.pushPrefEnv({
      set: [["browser.toolbars.bookmarks.visibility", visibility]],
    });
    try {
      for (const privateWin of [true, false]) {
        info(`Testing ${visibility} with private browsing ${privateWin}`);
        const win = await BrowserTestUtils.openNewBrowserWindow({
          private: privateWin,
        });
        try {
          const { gBrowser } = win;
          is(
            gBrowser.currentURI.spec,
            privateWin ? "about:privatebrowsing" : "about:blank",
            "Expected initial page"
          );
          if (!privateWin) {
            await waitForBookmarksToolbarVisibility({
              win,
              visible: visibility == "always",
            });
            await BrowserTestUtils.openNewForegroundTab({
              gBrowser,
              opening: "about:newtab",
            });
          }
          await waitForBookmarksToolbarVisibility({
            win,
            visible: visibility != "never",
          });
          await BrowserTestUtils.openNewForegroundTab({
            gBrowser,
            opening: "https://example.com",
          });
          await waitForBookmarksToolbarVisibility({
            win,
            visible: visibility == "always",
          });
        } finally {
          await BrowserTestUtils.closeWindow(win);
        }
      }
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});
