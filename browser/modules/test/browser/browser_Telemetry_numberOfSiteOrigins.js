/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

add_task(async function test_site_origins_with_iframe() {
  const root = getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "http://mochi.test:8888"
  );
  const url = root + "contain_iframe.html";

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
