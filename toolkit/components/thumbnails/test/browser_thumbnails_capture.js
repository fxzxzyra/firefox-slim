/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * These tests ensure that capturing a sites's thumbnail, saving it and
 * retrieving it from the cache works.
 */
add_task(async function thumbnails_capture() {
  // Create a tab with a red background.
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "data:text/html,<body bgcolor=ff0000></body>",
    },
    async browser => {
      await captureAndCheckColor(255, 0, 0, "we have a red thumbnail");

      // Load a page with a green background.
      let loaded = BrowserTestUtils.browserLoaded(browser);
      BrowserTestUtils.startLoadingURIString(
        browser,
        "data:text/html,<body bgcolor=00ff00></body>"
      );
      await loaded;
      await captureAndCheckColor(0, 255, 0, "we have a green thumbnail");

      // Load a page with a blue background.
      loaded = BrowserTestUtils.browserLoaded(browser);
      BrowserTestUtils.startLoadingURIString(
        browser,
        "data:text/html,<body bgcolor=0000ff></body>"
      );
      await loaded;
      await captureAndCheckColor(0, 0, 255, "we have a blue thumbnail");
    }
  );
});

add_task(async function thumbnails_capture_fullScale() {
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "data:text/html,<body style='margin:0;overflow:hidden;background:red'>",
    },
    async browser => {
      const [width, height] = await SpecialPowers.spawn(browser, [], () => [
        content.innerWidth,
        content.innerHeight,
      ]);
      const canvas = PageThumbs.createCanvas(window, 1, 1);
      const result = await PageThumbs.captureToCanvas(browser, canvas, {
        fullScale: true,
      });
      Assert.equal(result, canvas, "Capture returns the supplied canvas");
      Assert.equal(
        canvas.width,
        width,
        "Full-scale capture preserves page width"
      );
      Assert.equal(
        canvas.height,
        height,
        "Full-scale capture preserves page height"
      );
      Assert.deepEqual(
        Array.from(canvas.getContext("2d").getImageData(0, 0, 1, 1).data),
        [255, 0, 0, 255],
        "Full-scale capture contains the page pixels"
      );
    }
  );
});
