/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const CLOSEWATCHER_PAGE =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "page_with_closewatcher.html";

async function closeWithEscape(browser) {
  await SpecialPowers.spawn(browser, [], async () => {
    await ContentTaskUtils.waitForCondition(() => content.document.hasFocus());
    Assert.ok(
      !content.document.body.hasAttribute("data-closed"),
      "The watcher is still active before Escape"
    );
  });
  EventUtils.synthesizeKey("KEY_Escape");
  await SpecialPowers.spawn(browser, [], () =>
    ContentTaskUtils.waitForCondition(
      () => content.document.body.hasAttribute("data-closed"),
      "Escape closes the focused page's watcher"
    )
  );
}

add_task(async function test_escape_only_closes_focused_watcher() {
  await BrowserTestUtils.withNewTab(CLOSEWATCHER_PAGE, async first => {
    await BrowserTestUtils.withNewTab(CLOSEWATCHER_PAGE, closeWithEscape);
    await closeWithEscape(first);
  });
});
