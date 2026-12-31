/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

const TEST_ROOT = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.org"
);

add_task(async function test_site_origins_with_iframe() {
  const url = TEST_ROOT + "contain_iframe.html";

  // Let the first load establish the sampling interval.
  await BrowserTestUtils.withNewTab(
    { gBrowser, url, waitForStateStop: true },
    () => new Promise(resolve => Services.tm.idleDispatchToMainThread(resolve))
  );

  Services.fog.testResetFOG();
  await BrowserTestUtils.withNewTab(
    { gBrowser, url, waitForStateStop: true },
    async () => {
      const metric = Glean.geckoview.documentSiteOrigins;
      await TestUtils.waitForCondition(() => metric.testGetValue()?.count);
      Assert.equal(metric.testGetValue().sum, 2, "Count the page and its iframe");
    }
  );
});

add_task(async function test_current_frame_origins() {
  const count = () => BrowserUsageTelemetry.computeSiteOriginCount([window]);
  const initial = count();
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: TEST_ROOT + "blank_iframe.html", waitForStateStop: true },
    async browser => {
      Assert.equal(count(), initial + 1, "The empty frame adds no new site");

      async function navigate(url) {
        await SpecialPowers.spawn(browser, [url], async src => {
          const frame = content.document.querySelector("iframe");
          const loaded = ContentTaskUtils.waitForEvent(frame, "load");
          frame.src = src;
          await loaded;
        });
      }

      await navigate("https://example.com/");
      Assert.equal(count(), initial + 2, "The frame adds a second site");
      await navigate("https://example.net/");
      Assert.equal(count(), initial + 2, "Navigation replaces the previous site");
      await navigate("https://example.org/");
      Assert.equal(count(), initial + 1, "The parent site is counted once");
    }
  );
  Assert.equal(count(), initial, "Closing the tab removes its sites");
});
