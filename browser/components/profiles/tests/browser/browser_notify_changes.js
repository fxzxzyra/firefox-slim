/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

function waitForUpdate(source) {
  return TestUtils.topicObserved(
    "sps-profiles-updated",
    (_, data) => data === source
  );
}

add_task(async function test_profile_notifications() {
  const initialized = waitForUpdate("local");
  await initGroupDatabase();
  await initialized;

  const send = sinon.stub(SelectableProfileService, "sendCommandLine");
  registerCleanupFunction(() => send.restore());

  let profile;
  async function checkLocalChange(change) {
    send.resetHistory();
    const updated = waitForUpdate("local");
    await change();
    await updated;
    await TestUtils.waitForCondition(() => send.called);
    Assert.equal(send.callCount, 1);
    Assert.deepEqual(send.firstCall.args, [
      profile.path,
      ["--profiles-updated"],
      false,
    ]);
  }

  await checkLocalChange(async () => {
    profile = await SelectableProfileService.createNewProfile(
      false,
      null,
      "tests"
    );
  });
  Assert.notEqual(profile.path, SelectableProfileService.currentProfile.path);
  await checkLocalChange(() => profile.setNameAsync("Renamed"));

  const pref = "test.profiles.shared";
  registerCleanupFunction(() => Services.prefs.clearUserPref(pref));
  Services.prefs.setCharPref(pref, "local");
  await checkLocalChange(() => SelectableProfileService.trackPref(pref));

  // Model a write by another instance, then deliver its update command.
  const connection = await openDatabase();
  try {
    await connection.execute(
      "UPDATE SharedPrefs SET value = :value WHERE name = :name",
      { name: pref, value: "remote" }
    );
  } finally {
    await connection.close();
  }

  send.resetHistory();
  const updated = waitForUpdate("remote");
  const cmdLine = Cu.createCommandLine(
    ["--profiles-updated"],
    null,
    Ci.nsICommandLine.STATE_REMOTE_AUTO
  );
  Cc["@mozilla.org/browser/selectable-profiles-service-clh;1"]
    .createInstance(Ci.nsICommandLineHandler)
    .handle(cmdLine);
  await updated;
  Assert.equal(Services.prefs.getCharPref(pref), "remote");
  Assert.ok(send.notCalled, "Remote changes are not sent back");
});
