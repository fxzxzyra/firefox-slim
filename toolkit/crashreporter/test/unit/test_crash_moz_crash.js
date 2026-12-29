const { BackgroundTasksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BackgroundTasksTestUtils.sys.mjs"
);
BackgroundTasksTestUtils.init(this);

function checkAbortAnnotations(extra) {
  Assert.equal(extra.TestKey, "TestValue");
  Assert.ok(!("OOMAllocationSize" in extra));
  Assert.ok(!("JSOutOfMemory" in extra));
  Assert.ok(!("JSLargeAllocationFailure" in extra));
}

add_task(async function test_runtime_abort() {
  await do_crash(
    function () {
      crashType = CrashTestUtils.CRASH_MOZ_CRASH;
      crashReporter.annotateCrashReport("TestKey", "initial");
      crashReporter.annotateCrashReport("TestKey", "TestValue");
      crashReporter.annotateCrashReport("TestUnicode", "removed");
      crashReporter.removeCrashReportAnnotation("TestUnicode");
    },
    (mdump, extra) => {
      checkAbortAnnotations(extra);
      Assert.ok(!("TestUnicode" in extra), "Removed annotations stay absent");
    },
    true // A runtime abort can exit with status zero.
  );
});

add_task(async function test_background_task_abort() {
  await withCrashEventDir(() =>
    BackgroundTasksTestUtils.do_backgroundtask("crash", {
      extraArgs: [String(CrashTestUtils.CRASH_MOZ_CRASH), "TestKey", "TestValue"],
    })
  );
  await handleMinidump((mdump, extra) => {
    checkAbortAnnotations(extra);
    Assert.equal(extra.BackgroundTaskMode, "1");
    Assert.equal(extra.BackgroundTaskName, "crash");
    Assert.equal(extra.HeadlessMode, "1");
  });
});
