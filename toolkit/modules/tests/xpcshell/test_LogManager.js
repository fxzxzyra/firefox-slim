/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { LogManager } = ChromeUtils.importESModule(
  "resource://gre/modules/LogManager.sys.mjs"
);
const { Log } = ChromeUtils.importESModule(
  "resource://gre/modules/Log.sys.mjs"
);
const logManagerDefaultOptions = {
  logFileSubDirectoryEntries: ["test-logs"],
};

// Returns an array of [consoleAppender, dumpAppender, [fileAppenders]] for
// the specified log.  Note that fileAppenders will usually have length=1
function getAppenders(log) {
  let capps = log.appenders.filter(app => app instanceof Log.ConsoleAppender);
  equal(capps.length, 1, "should only have one console appender");
  let dapps = log.appenders.filter(app => app instanceof Log.DumpAppender);
  equal(dapps.length, 1, "should only have one dump appender");
  let fapps = log.appenders.filter(
    app => app instanceof LogManager.StorageStreamAppender
  );
  return [capps[0], dapps[0], fapps];
}

// Test that the correct thing happens when no prefs exist for the log manager.
add_task(async function test_noPrefs() {
  // tell the log manager to init with a pref branch that doesn't exist.
  let lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "no-such-branch.",
    logNames: ["TestLog"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog");
  let [capp, dapp, fapps] = getAppenders(log);
  // The console appender gets "Fatal" while the "dump" appender gets "Error" levels
  equal(capp.level, Log.Level.Fatal);
  equal(dapp.level, Log.Level.Error);
  // and the file (stream) appender gets Debug by default
  equal(fapps.length, 1, "only 1 file appender");
  equal(fapps[0].level, Log.Level.Debug);
  lm.finalize();
});

// Test that changes to the prefs used by the log manager are updated dynamically.
add_task(async function test_PrefChanges() {
  Services.prefs.setStringPref(
    "log-manager.test.log.appender.console",
    "Trace"
  );
  Services.prefs.setStringPref("log-manager.test.log.appender.dump", "Trace");
  Services.prefs.setStringPref(
    "log-manager.test.log.appender.file.level",
    "Trace"
  );
  let lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager.test.",
    logNames: ["TestLog2"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog2");
  let [capp, dapp, [fapp]] = getAppenders(log);
  equal(capp.level, Log.Level.Trace);
  equal(dapp.level, Log.Level.Trace);
  equal(fapp.level, Log.Level.Trace);
  // adjust the prefs and they should magically be reflected in the appenders.
  Services.prefs.setStringPref(
    "log-manager.test.log.appender.console",
    "Debug"
  );
  Services.prefs.setStringPref("log-manager.test.log.appender.dump", "Debug");
  Services.prefs.setStringPref(
    "log-manager.test.log.appender.file.level",
    "Warn"
  );
  equal(capp.level, Log.Level.Debug);
  equal(dapp.level, Log.Level.Debug);
  equal(fapp.level, Log.Level.Warn);
  // and invalid values should cause them to fallback to their defaults.
  Services.prefs.setStringPref("log-manager.test.log.appender.console", "xxx");
  Services.prefs.setStringPref("log-manager.test.log.appender.dump", "xxx");
  Services.prefs.setStringPref(
    "log-manager.test.log.appender.file.level",
    "xxx"
  );
  equal(capp.level, Log.Level.Fatal);
  equal(dapp.level, Log.Level.Error);
  equal(fapp.level, Log.Level.Debug);
  lm.finalize();
});

// Test that the same log used by multiple log managers does the right thing.
add_task(async function test_SharedLogs() {
  // create the prefs for the first instance.
  Services.prefs.setStringPref(
    "log-manager-1.test.log.appender.console",
    "Trace"
  );
  Services.prefs.setStringPref("log-manager-1.test.log.appender.dump", "Trace");
  Services.prefs.setStringPref(
    "log-manager-1.test.log.appender.file.level",
    "Trace"
  );
  let lm1 = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager-1.test.",
    logNames: ["TestLog3"],
    logFilePrefix: "test",
  });

  // and the second.
  Services.prefs.setStringPref(
    "log-manager-2.test.log.appender.console",
    "Debug"
  );
  Services.prefs.setStringPref("log-manager-2.test.log.appender.dump", "Debug");
  Services.prefs.setStringPref(
    "log-manager-2.test.log.appender.file.level",
    "Debug"
  );
  let lm2 = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager-2.test.",
    logNames: ["TestLog3"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog3");
  let [capp, dapp] = getAppenders(log);

  // console and dump appenders should be "trace" as it is more verbose than
  // "debug"
  equal(capp.level, Log.Level.Trace);
  equal(dapp.level, Log.Level.Trace);

  // Set the prefs on the -1 branch to "Error" - it should then end up with
  // "Debug" from the -2 branch.
  Services.prefs.setStringPref(
    "log-manager-1.test.log.appender.console",
    "Error"
  );
  Services.prefs.setStringPref("log-manager-1.test.log.appender.dump", "Error");
  Services.prefs.setStringPref(
    "log-manager-1.test.log.appender.file.level",
    "Error"
  );

  equal(capp.level, Log.Level.Debug);
  equal(dapp.level, Log.Level.Debug);

  lm1.finalize();
  lm2.finalize();
});

async function checkLogFile(prefix) {
  const dir = PathUtils.join(
    PathUtils.profileDir,
    ...logManagerDefaultOptions.logFileSubDirectoryEntries
  );
  const files = await IOUtils.getChildren(dir, { ignoreAbsent: true });
  Assert.equal(files.length, prefix ? 1 : 0);
  if (prefix) {
    const name = PathUtils.filename(files[0]);
    Assert.ok(
      name.startsWith(prefix + "-test-") && name.endsWith(".txt"),
      name
    );
    await IOUtils.remove(files[0]);
  }
}

// Test that we correctly write error logs by default
add_task(async function test_logFileErrorDefault() {
  let lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager.test.",
    logNames: ["TestLog2"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog2");
  log.error("an error message");
  Assert.equal(await lm.resetFileLog(), lm.ERROR_LOG_WRITTEN);
  // One error log file exists.
  await checkLogFile("error");

  lm.finalize();
});

// Test that we correctly write success logs.
add_task(async function test_logFileSuccess() {
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnError",
    false
  );
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnSuccess",
    false
  );

  let lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager.test.",
    logNames: ["TestLog2"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog2");
  log.info("an info message");
  await lm.resetFileLog();
  // Zero log files exist.
  await checkLogFile(null);

  // Reset logOnSuccess and do it again - log should appear.
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnSuccess",
    true
  );
  log.info("an info message");
  await lm.resetFileLog();

  await checkLogFile("success");

  // Now test with no "reason" specified and no "error" record.
  log.info("an info message");
  await lm.resetFileLog();
  // should get a "success" entry.
  await checkLogFile("success");

  // With no "reason" and an error record - should get no success log.
  log.error("an error message");
  await lm.resetFileLog();
  // should get no entry
  await checkLogFile(null);

  // And finally now with no error, to ensure that the fact we had an error
  // previously doesn't persist after the .resetFileLog call.
  log.info("an info message");
  await lm.resetFileLog();
  await checkLogFile("success");

  lm.finalize();
});

// Test that we correctly write error logs.
add_task(async function test_logFileError() {
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnError",
    false
  );
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnSuccess",
    false
  );

  let lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot: "log-manager.test.",
    logNames: ["TestLog2"],
    logFilePrefix: "test",
  });

  let log = Log.repository.getLogger("TestLog2");
  log.info("an info message");
  let reason = await lm.resetFileLog();
  Assert.equal(reason, null, "null returned when no file created.");
  // Zero log files exist.
  await checkLogFile(null);

  // Reset logOnSuccess - success logs should appear if no error records.
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnSuccess",
    true
  );
  log.info("an info message");
  reason = await lm.resetFileLog();
  Assert.equal(reason, lm.SUCCESS_LOG_WRITTEN);
  await checkLogFile("success");

  // Set logOnError and unset logOnSuccess - error logs should appear.
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnSuccess",
    false
  );
  Services.prefs.setBoolPref(
    "log-manager.test.log.appender.file.logOnError",
    true
  );
  log.error("an error message");
  reason = await lm.resetFileLog();
  Assert.equal(reason, lm.ERROR_LOG_WRITTEN);
  await checkLogFile("error");

  // Now test with no "error" record.
  log.info("an info message");
  reason = await lm.resetFileLog();
  // should get no file
  Assert.equal(reason, null);
  await checkLogFile(null);

  // With an error record we should get an error log.
  log.error("an error message");
  reason = await lm.resetFileLog();
  // should get en error log
  Assert.equal(reason, lm.ERROR_LOG_WRITTEN);
  await checkLogFile("error");

  // And finally now with success, to ensure that the fact we had an error
  // previously doesn't persist after the .resetFileLog call.
  log.info("an info message");
  await lm.resetFileLog();
  await checkLogFile(null);

  lm.finalize();
});

add_task(async function test_logRetention() {
  const prefRoot = "log-manager.retention.";
  const maxAgePref = prefRoot + "log.appender.file.maxErrorAge";
  const lm = new LogManager({
    ...logManagerDefaultOptions,
    prefRoot,
    logNames: ["TestRetention"],
    logFilePrefix: "test",
  });
  const dir = PathUtils.join(
    PathUtils.profileDir,
    ...lm.logFileSubDirectoryEntries
  );
  Services.prefs.setIntPref(maxAgePref, 3600);
  try {
    await IOUtils.makeDirectory(dir);
    const old = Date.now() - 2 * 3600 * 1000;
    for (const name of [
      "error-test-1.txt",
      "success-test-1.txt",
      "other.txt",
    ]) {
      const path = PathUtils.join(dir, name);
      await IOUtils.writeUTF8(path, "");
      await IOUtils.setModificationTime(path, old);
    }
    const recent = PathUtils.join(dir, "success-test-2.txt");
    await IOUtils.writeUTF8(recent, "");

    Log.repository.getLogger("TestRetention").error("Trigger log rotation");
    Assert.equal(await lm.resetFileLog(), lm.ERROR_LOG_WRITTEN);

    Assert.ok(!(await IOUtils.exists(PathUtils.join(dir, "error-test-1.txt"))));
    Assert.ok(
      !(await IOUtils.exists(PathUtils.join(dir, "success-test-1.txt")))
    );
    Assert.ok(await IOUtils.exists(recent));
    Assert.ok(await IOUtils.exists(PathUtils.join(dir, "other.txt")));
  } finally {
    lm.finalize();
    Services.prefs.clearUserPref(maxAgePref);
    await IOUtils.remove(dir, { recursive: true });
  }
});
