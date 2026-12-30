/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Test that CrashMonitor.sys.mjs is correctly loaded from XPCOM component
 */
add_task(async function test_register() {
  let cm = Cc["@mozilla.org/toolkit/crashmonitor;1"].createInstance(
    Ci.nsIObserver
  );

  await IOUtils.writeJSON(sessionCheckpointsPath, { "final-ui-startup": true });
  cm.observe(null, "profile-after-change", null);
  Assert.deepEqual(await CrashMonitor.previousCheckpoints, {
    "final-ui-startup": true,
  });
});
