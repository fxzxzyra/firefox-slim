/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_init() {
  Assert.throws(
    () => CrashMonitor.previousCheckpoints,
    /Error/,
    "Checkpoints are unavailable before initialization"
  );
  const previous = CrashMonitor.init();
  Assert.throws(() => CrashMonitor.init(), /Error/, "Reject reinitialization");
  Assert.strictEqual(CrashMonitor.previousCheckpoints, previous);
  await previous;
});
