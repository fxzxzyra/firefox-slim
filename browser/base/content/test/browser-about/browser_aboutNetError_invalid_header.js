/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const INVALID_HEADER =
  "https://example.com/browser/browser/base/content/test/browser-about/invalid_header.sjs";

add_task(async function test_invalidHeaderValue() {
  const tab = await openErrorPage(INVALID_HEADER);
  try {
    await checkNetErrorPage(tab.linkedBrowser, "invalidHeaderValue", {
      canRetry: false,
    });
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});
