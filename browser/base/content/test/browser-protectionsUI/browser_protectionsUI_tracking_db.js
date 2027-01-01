/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_PAGE =
  "https://example.net/browser/browser/base/content/test/browser-protectionsUI/trackerCookiePage.html";

add_setup(async function () {
  await UrlClassifierTestUtils.addTestTrackers();

  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "network.cookie.cookieBehavior",
        Ci.nsICookieService.BEHAVIOR_PARTITION_FOREIGN,
      ],
    ],
  });

  registerCleanupFunction(() => {
    return UrlClassifierTestUtils.cleanupTestTrackers();
  });
});

// Verify that the partitioned tracker cookies are recorded in the tracking DB.
add_task(async function testPartitionedTrackerCookiesInTrackingDB() {
  await TrackingDBService.clearAll();

  // Open a tab which embeds a third-party tracker iframe which sets a cookie.
  let tab = await BrowserTestUtils.openNewForegroundTab({
    url: TEST_PAGE,
    gBrowser,
  });

  await BrowserTestUtils.removeTab(tab);

  const entry = await TestUtils.waitForCondition(async () => {
    const events = await TrackingDBService.getEventsByDateRange(0, Date.now());
    return events.find(
      event =>
        event.getResultByName("type") ==
        Ci.nsITrackingDBService.TRACKING_COOKIES_ID
    );
  }, "Waiting for the tracking cookie event");
  Assert.ok(
    entry,
    "Partitioned tracker cookies are recorded in the tracking DB"
  );
});
