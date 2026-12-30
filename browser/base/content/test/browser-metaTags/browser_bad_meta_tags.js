/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

const TEST_PATH =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "bad_meta_tags.html";

add_task(async function test_bad_meta_tags() {
  const pageInfo = await collectPageInfo(TEST_PATH);
  is(
    pageInfo.description,
    "description",
    "Empty descriptions do not replace a valid description"
  );
  is(
    pageInfo.previewImageURL.href,
    // eslint-disable-next-line sdl/no-insecure-url
    "http://test.com/twitter-image.jpg",
    "Unsupported image schemes do not replace a valid preview"
  );
});
