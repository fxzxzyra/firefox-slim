/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

// Test SessionStartup.sessionType in the following scenario:
// - valid sessionstore.jsonlz4;
// - valid sessionCheckpoints.json with all checkpoints;
// - the session store has been loaded

add_task(async function test_startup_session_async() {
  let profd = do_get_profile();
  Services.fog.initializeFOG();
  const SessionFile = ChromeUtils.importESModule(
    "moz-src:///browser/components/sessionstore/SessionFile.sys.mjs"
  ).SessionFile;

  let sourceCheckpoints = do_get_file("data/sessionCheckpoints_all.json");
  sourceCheckpoints.copyTo(profd, "sessionCheckpoints.json");

  await writeSessionFixture("sessionstore_valid.js", SessionFile.Paths.clean);
  await new Promise(resolve => afterSessionStartupInitialization(resolve));
  Assert.equal(SessionStartup.sessionType, SessionStartup.DEFER_SESSION);
  Assert.deepEqual(
    shutdownSuccessEvents(),
    [{ shutdown_ok: "false", shutdown_reason: "N/A" }],
    "A clean shutdown is recorded once, with shutdown_ok inverted."
  );
  Assert.deepEqual(
    shutdownOkCounts(),
    { clean: 1, unclean: null },
    "shutdown_ok counts the shutdown as clean."
  );
});
