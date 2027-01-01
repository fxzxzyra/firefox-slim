/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function () {
  let testWindow = await BrowserTestUtils.openNewBrowserWindow();
  try {
    let browser = testWindow.gBrowser.selectedBrowser;
    await BrowserTestUtils.loadURIString({
      browser,
      uriString: "data:text/html,<h1>A Page</h1>",
    });
    await SimpleTest.promiseFocus(browser);

    ok(!testWindow.gFindBarInitialized, "find bar is not initialized");

    let findBarOpenPromise = BrowserTestUtils.waitForEvent(
      testWindow.gBrowser,
      "findbaropen"
    );
    EventUtils.synthesizeKey("/", {}, testWindow);
    await findBarOpenPromise;

    ok(testWindow.gFindBarInitialized, "find bar is now initialized");
    ok(!testWindow.gFindBar.hidden, "Typing / opens the find bar");
  } finally {
    await BrowserTestUtils.closeWindow(testWindow);
  }
});
