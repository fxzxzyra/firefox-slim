/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/*
  Ensures that the Firefox View tab can be reloaded via:
  - Clicking the Refresh button in the toolbar
  - Using the various keyboard shortcuts
*/
add_task(async function test_reload_firefoxview() {
  await withFirefoxView({}, async browser => {
    const initialURI = browser.currentURI.spec;
    let reloadButton = document.getElementById("reload-button");
    let tabLoaded = BrowserTestUtils.browserLoaded(browser);
    EventUtils.synthesizeMouseAtCenter(
      reloadButton,
      {},
      browser.documentGlobal
    );
    await tabLoaded;
    is(browser.currentURI.spec, initialURI, "Reload keeps the current view");

    let keys = [
      ["R", { accelKey: true }],
      ["R", { accelKey: true, shift: true }],
      ["VK_F5", {}],
      ["VK_F5", { accelKey: true }],
    ];

    for (const [key, modifiers] of keys) {
      tabLoaded = BrowserTestUtils.browserLoaded(browser);
      EventUtils.synthesizeKey(key, modifiers, browser.documentGlobal);
      await tabLoaded;
      is(browser.currentURI.spec, initialURI, `${key} keeps the current view`);
    }
  });
});
