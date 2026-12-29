/* import-globals-from ../unit/head_crashreporter.js */
load("../unit/head_crashreporter.js");

add_task(async function run_test() {
  if (!("@mozilla.org/toolkit/crash-reporter;1" in Cc)) {
    dump(
      "INFO | test_content_phc3.js | Can't test crashreporter in a non-libxul build.\n"
    );
    return;
  }

  // For some unknown reason, having multiple do_content_crash() calls in a
  // single test doesn't work. That explains why this test exists separately
  // from test_content_phc.js.
  await do_content_crash(
    function () {
      crashType = CrashTestUtils.CRASH_PHC_BOUNDS_VIOLATION;
    },
    function (mdump, extra) {
      checkPHCAnnotations(extra, "GuardPage", 96, /* hasFreeStack */ false);
    }
  );
});
