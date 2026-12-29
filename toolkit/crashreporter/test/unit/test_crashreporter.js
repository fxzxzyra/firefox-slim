const { BackgroundTasksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BackgroundTasksTestUtils.sys.mjs"
);
BackgroundTasksTestUtils.init(this);

const invalidArg = error => error.result === Cr.NS_ERROR_INVALID_ARG;

add_task(function test_moz_crashreporter() {
  const testUtils = Cc[
    "@mozilla.org/toolkit/crashreporter-test-utils;1"
  ].getService(Ci.nsICrashReporterTestUtils);
  const cr = Services.appinfo;
  Assert.ok(cr.crashReporterEnabled);
  Assert.greater(testUtils.getCrashHelperPid(), 0);

  Assert.throws(
    () => cr.serverURL,
    error => error.result === Cr.NS_ERROR_FAILURE
  );
  const urls = ["http://example.com/submit", "https://example.org/submit"];
  for (const url of urls) {
    cr.serverURL = Services.io.newURI(url);
    Assert.equal(cr.serverURL.spec, url);
  }
  Assert.throws(() => {
    cr.serverURL = Services.io.newURI("ftp://example.com/submit");
  }, invalidArg);
  Assert.equal(cr.serverURL.spec, urls.at(-1));

  const originalPath = cr.minidumpPath;
  Assert.notEqual(originalPath.path, "");
  try {
    const cwd = do_get_cwd();
    cr.minidumpPath = cwd;
    Assert.equal(cr.minidumpPath.path, cwd.path);
  } finally {
    cr.minidumpPath = originalPath;
  }
});

add_task(function test_annotation_keys() {
  const cr = Services.appinfo;
  const pref = "toolkit.crash_annotation.testing_validation";
  // Invalid keys would trigger a debug assertion outside validation mode.
  Services.prefs.setBoolPref(pref, true);
  try {
    for (const key of [undefined, "foobar"]) {
      Assert.throws(() => cr.annotateCrashReport(key, ""), invalidArg);
      Assert.throws(() => cr.removeCrashReportAnnotation(key), invalidArg);
    }
  } finally {
    Services.prefs.clearUserPref(pref);
  }
});

add_task(async function test_crashreporter_disabled() {
  let status;
  const exitCode = await BackgroundTasksTestUtils.do_backgroundtask(
    "crashReporterStatus",
    {
      extraEnv: { MOZ_CRASHREPORTER_DISABLE: "1", MOZ_CRASHREPORTER: "" },
      onStdoutLine(line) {
        const match = line.match(/CRASH_INFO=(\{.*\})/);
        if (match) {
          status = JSON.parse(match[1]);
        }
      },
    }
  );
  Assert.equal(exitCode, 0);
  Assert.ok(status, "The background task returned the crash reporter state");
  Assert.equal(status.crashReporterEnabled, false);
  Assert.equal(status.crashHelperPid, 0);
  Assert.equal(status.serverURL.error, Cr.NS_ERROR_NOT_INITIALIZED);
  Assert.equal(status.minidumpPath.error, Cr.NS_ERROR_NOT_INITIALIZED);
});
