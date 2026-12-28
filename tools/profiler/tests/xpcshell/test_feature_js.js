/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Test that JS capturing works as expected.
 */
add_task(async () => {
  const entries = 10000;
  const interval = 1;
  const threads = [];
  const features = ["js"];

  await Services.profiler.StartProfiler(entries, interval, features, threads);

  // Call the following to get a nice stack in the profiler:
  // functionA -> functionB -> functionC -> captureAtLeastOneJsSample
  const sampleIndex = await functionA();

  const profile = await ProfilerTestUtils.stopNowAndGetProfile();

  const [thread] = profile.threads;
  const { samples } = thread;

  const inflatedStackFrames = getInflatedStackLocations(
    thread,
    samples.data[sampleIndex]
  );

  expectStackToContain(
    inflatedStackFrames,
    [
      "(root)",
      "js::RunScript",
      // The following regexes match a string similar to:
      //
      // "functionA (/gecko/obj/_tests/xpcshell/tools/profiler/tests/xpcshell/test_feature_js.js:47:0)[0]"
      // or
      // "functionA (test_feature_js.js:47:0)[0]"
      //
      // Note: The [N] suffix is the source index in the sources table.
      //
      //          this matches the script location
      //          |                       match the line number
      //          |                       |   match the column number
      //          |                       |   |   match source index
      //          v                       v   v   v
      /^functionA \(.*test_feature_js\.js:\d+:\d+\)\[\d+\]$/,
      /^functionB \(.*test_feature_js\.js:\d+:\d+\)\[\d+\]$/,
      /^functionC \(.*test_feature_js\.js:\d+:\d+\)\[\d+\]$/,
    ],
    "The stack contains a few frame labels, as well as the JS functions that we called."
  );
});

function functionA() {
  return functionB();
}

function functionB() {
  return functionC();
}

async function functionC() {
  return ProfilerTestUtils.captureAtLeastOneJsSample();
}

add_task(async function test_allocation_recording_after_restart() {
  const entries = 100000;
  const interval = 1;
  const threads = ["GeckoMain"];
  const retained = [];

  function allocateObjects() {
    const objects = [];
    for (let index = 0; index < 100000; index++) {
      objects.push({ index });
    }
    retained.push(objects);
  }

  try {
    await Services.profiler.StartProfiler(
      entries,
      interval,
      ["js", "jsallocations"],
      threads
    );
    allocateObjects();
    const recordingProfile = Services.profiler.getProfileData();
    Assert.greater(
      ProfilerTestUtils.getPayloadsOfType(
        recordingProfile.threads[0],
        "JS allocation"
      ).length,
      0,
      "Allocation recording is enabled before the restart"
    );

    await Services.profiler.StartProfiler(entries, interval, ["js"], threads);
    allocateObjects();
    const profile = await ProfilerTestUtils.stopNowAndGetProfile();
    Assert.equal(
      ProfilerTestUtils.getPayloadsOfType(profile.threads[0], "JS allocation")
        .length,
      0,
      "Restarting without allocation recording removes the previous callback"
    );
    Assert.equal(retained[1][99999].index, 99999);
  } finally {
    if (Services.profiler.IsActive()) {
      await Services.profiler.StopProfiler();
    }
  }
});
