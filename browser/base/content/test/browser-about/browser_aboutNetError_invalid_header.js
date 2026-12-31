/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const INVALID_HEADER =
  "https://example.com/browser/browser/base/content/test/browser-about/invalid_header.sjs";

add_task(async function test_invalidHeaderValue() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    let tab;
    try {
      tab = await openErrorPage(INVALID_HEADER);
      await checkNetErrorPage(tab.linkedBrowser, "invalidHeaderValue", {
        useCard,
        canRetry: false,
      });
    } finally {
      if (tab) {
        BrowserTestUtils.removeTab(tab);
      }
      await SpecialPowers.popPrefEnv();
    }
  }
});
