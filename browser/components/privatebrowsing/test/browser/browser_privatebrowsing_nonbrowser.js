"use strict";

/**
 * Tests that we fire the last-pb-context-exited observer notification
 * when the last private browsing window closes, even if a chrome window
 * was opened from that private browsing window.
 */
add_task(async function () {
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  let chromeWin = win.open(
    "chrome://browser/content/aboutDialog.xhtml",
    "_blank",
    "chrome,resizable,toolbar"
  );
  await BrowserTestUtils.waitForEvent(chromeWin, "load");
  let obsPromise = TestUtils.topicObserved("last-pb-context-exited");
  await BrowserTestUtils.closeWindow(win);
  await obsPromise;
  Assert.ok(!chromeWin.closed, "The chrome window outlives the private session");
  chromeWin.close();
});
