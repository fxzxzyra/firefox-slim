/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_startup_invalid_session() {
  let profd = do_get_profile();
  const SessionFile = ChromeUtils.importESModule(
    "moz-src:///browser/components/sessionstore/SessionFile.sys.mjs"
  ).SessionFile;

  let sourceCheckpoints = do_get_file("data/sessionCheckpoints_all.json");
  sourceCheckpoints.copyTo(profd, "sessionCheckpoints.json");

  await writeSessionFixture("sessionstore_invalid.js", SessionFile.Paths.clean);
  await new Promise(resolve => afterSessionStartupInitialization(resolve));
  Assert.equal(SessionStartup.sessionType, SessionStartup.NO_SESSION);
});
