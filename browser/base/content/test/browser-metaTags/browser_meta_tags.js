/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

const TEST_PATH =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "meta_tags.html";

function checkPageInfo(pageInfo) {
  is(pageInfo.description, "og:description", "got the correct description");
  is(
    pageInfo.previewImageURL.href,
    "https://test.com/og-image-secure-url.jpg",
    "got the correct preview image"
  );
}

add_task(async function test_metadata() {
  checkPageInfo(await collectPageInfo(TEST_PATH));
});

add_task(async function multiple_tabs() {
  // Require a fresh update from the delayed image tag.
  await PlacesUtils.history.clear();
  checkPageInfo(await collectPageInfo(TEST_PATH, { backgroundTab: true }));
});
