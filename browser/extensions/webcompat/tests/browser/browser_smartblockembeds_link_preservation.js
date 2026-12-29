/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */
"use strict";

/**
 * Tests that SmartBlock preserves links and text content from blocked embeds
 */

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.urlbar.trustPanel.featureGate", false],
      [TRACKING_PREF, true],
      [SMARTBLOCK_EMBEDS_ENABLED_PREF, true],
    ],
  });

  await UrlClassifierTestUtils.addTestTrackers();
  await generateTestShims();

  registerCleanupFunction(() => {
    UrlClassifierTestUtils.cleanupTestTrackers();
  });
});

async function checkPreservedLink(url, href, text, paragraphs) {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    waitForLoad: true,
  });
  try {
    await loadSmartblockPageOnTab(tab, url);
    await SpecialPowers.spawn(
      tab.linkedBrowser,
      [href, text, paragraphs],
      (expectedHref, expectedText, expectedParagraphs) => {
        const placeholder = content.document.querySelector(
          ".shimmed-embedded-content"
        );
        const preserved = placeholder.nextElementSibling;
        const link = preserved.querySelector("a[href]");
        is(link.href, expectedHref, "The original destination is preserved");
        is(
          link.textContent.trim(),
          expectedText,
          "The original link text is preserved"
        );
        is(link.target, "_blank", "The link opens in a new tab");
        ok(link.relList.contains("noopener"), "The new tab has no opener");
        ok(link.relList.contains("noreferrer"), "The link sends no referrer");
        for (const paragraph of expectedParagraphs) {
          ok(
            preserved.textContent.includes(paragraph),
            "The surrounding post text is preserved"
          );
        }
      }
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_smartblock_preserves_links_and_text() {
  await checkPreservedLink(
    TEST_PAGE_WITH_SMARTBLOCK_COMPATIBLE_EMBED,
    "https://example.com/post/12345",
    "View original post",
    ["Check out this content", "Posted by @testuser"]
  );
});

add_task(
  async function test_smartblock_preserves_link_when_container_is_link() {
    await checkPreservedLink(
      TEST_PAGE_WITH_SMARTBLOCK_LINK_CONTAINER_EMBED,
      "https://example.com/profile/testuser",
      "View profile",
      []
    );
  }
);
