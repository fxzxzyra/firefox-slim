/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

add_task(async function test_find_selection_in_new_window() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    let browser = win.gBrowser.selectedBrowser;
    await BrowserTestUtils.loadURIString({
      browser,
      uriString: "data:text/html,<h1>Select Me</h1>",
    });
    await SimpleTest.promiseFocus(win);
    ok(!win.gFindBarInitialized, "find bar is not yet initialized");
    let findBar = await win.gFindBarPromise;

    await SpecialPowers.spawn(browser, [], () => {
      content
        .getSelection()
        .selectAllChildren(content.document.querySelector("h1"));
    });

    await findBar.onFindCommand();
    is(
      findBar._findField.value,
      "Select Me",
      "Findbar is initialized with selection"
    );
    findBar.close();
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
