/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_invalid_file() {
  await IOUtils.writeJSON(sessionCheckpointsPath, 1234);
  Assert.strictEqual(await CrashMonitor.init(), null);
  Assert.strictEqual(await CrashMonitor.previousCheckpoints, null);
});
