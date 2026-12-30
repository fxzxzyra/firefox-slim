/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const URL =
  "http://mochi.test:8888/browser/toolkit/components/thumbnails/" +
  "test/background_red.html?" +
  Date.now();

add_task(async function test_capture_creates_thumbnail() {
  let file = thumbnailFile(URL);
  ok(!file.exists(), "No thumbnail before capture");
  await PlacesTestUtils.addVisits(makeURI(URL));

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: URL,
    },
    async browser => {
      await PageThumbs.captureAndStore(browser);
      await whenFileExists(URL);
    }
  );

  ok(
    file.fileSize > 0,
    "Capture wrote a nonempty thumbnail at the expected path"
  );
});
