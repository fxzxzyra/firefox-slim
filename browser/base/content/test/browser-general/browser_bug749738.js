/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const DUMMY_PAGE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.org/browser/browser/base/content/test/browser-general/dummy_page.html";

/**
 * This test checks that if you search for something on one tab, then close
 * that tab and have the find bar open on the next tab you get switched to,
 * closing the find bar in that tab works without exceptions.
 */
add_task(async function test_bug749738() {
  let original = await gFindBarPromise;
  original.open();
  try {
    await BrowserTestUtils.withNewTab(DUMMY_PAGE, async browser => {
      let findBar = await gFindBarPromise;
      await findBar.onFindCommand();
      EventUtils.sendString("Dummy");
      await TestUtils.waitForCondition(
        () => browser.finder.searchString == "Dummy",
        "Wait for the search result before closing the tab"
      );
    });

    is(gFindBar, original, "The original tab has its own find bar");
    ok(!original.hidden, "The original find bar is still open");
  } finally {
    original.close();
  }
  ok(original.hidden, "The original find bar closes after switching back");
});
