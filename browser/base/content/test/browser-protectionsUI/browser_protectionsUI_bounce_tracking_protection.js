/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_purged_bounce_trackers_increment_tracker_count() {
  const btp = Cc["@mozilla.org/bounce-tracking-protection;1"].getService(
    Ci.nsIBounceTrackingProtection
  );
  registerCleanupFunction(async () => {
    btp.clearAll();
    await TrackingDBService.clearAll();
  });

  const sites = ["example.com", "example.net", "example.org"];
  for (const mode of [
    Ci.nsIBounceTrackingProtection.MODE_ENABLED_DRY_RUN,
    Ci.nsIBounceTrackingProtection.MODE_ENABLED,
  ]) {
    await SpecialPowers.pushPrefEnv({
      set: [["privacy.bounceTrackingProtection.mode", mode]],
    });
    btp.clearAll();
    await TrackingDBService.clearAll();
    for (const site of sites) {
      btp.testAddBounceTrackerCandidate({}, site, 1);
    }

    Assert.deepEqual(
      (await btp.testRunPurgeBounceTrackers()).sort(),
      sites,
      "Both modes should process all eligible trackers"
    );
    if (mode == Ci.nsIBounceTrackingProtection.MODE_ENABLED) {
      await TestUtils.waitForCondition(
        async () => (await TrackingDBService.sumAllEvents()) == sites.length,
        "The database should count every purged site"
      );
    } else {
      Assert.equal(
        await TrackingDBService.sumAllEvents(),
        0,
        "A dry run should not record any purges"
      );
    }
    await SpecialPowers.popPrefEnv();
  }
});
