/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

const TEST_PATH =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "meta_tags.html";

async function checkPageInfo(browser) {
  let pageInfo = await waitForPageInfo(
    TEST_PATH,
    "https://test.com/og-image-url"
  );
  is(
    pageInfo.description,
    "og:description",
    "Open Graph description takes precedence"
  );

  const secureImage = "https://test.com/og-image-secure-url.jpg";
  await SpecialPowers.spawn(browser, [secureImage], url => {
    let meta = content.document.createElement("meta");
    meta.content = url;
    meta.setAttribute("property", "og:image:secure_url");
    content.document.head.appendChild(meta);
  });

  pageInfo = await waitForPageInfo(TEST_PATH, secureImage);
  is(
    pageInfo.description,
    "og:description",
    "A later image preserves the description"
  );
}

add_task(async function test_metadata() {
  await BrowserTestUtils.withNewTab(TEST_PATH, checkPageInfo);
});

add_task(async function multiple_tabs() {
  await PlacesUtils.history.clear();
  await BrowserTestUtils.withNewTab(TEST_PATH, async browser => {
    let extraTab = BrowserTestUtils.addTab(gBrowser, "about:blank");
    try {
      await checkPageInfo(browser);
    } finally {
      BrowserTestUtils.removeTab(extraTab);
    }
  });
});
