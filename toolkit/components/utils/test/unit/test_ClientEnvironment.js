/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

ChromeUtils.defineESModuleGetters(this, {
  ClientEnvironmentBase:
    "resource://gre/modules/components-utils/ClientEnvironment.sys.mjs",
  Region: "resource://gre/modules/Region.sys.mjs",
  RegionTestUtils: "resource://testing-common/RegionTestUtils.sys.mjs",
  TelemetryController: "resource://gre/modules/TelemetryController.sys.mjs",
  TestUtils: "resource://testing-common/TestUtils.sys.mjs",
  updateAppInfo: "resource://testing-common/AppInfo.sys.mjs",
});

add_setup(() => {
  updateAppInfo();
});

add_task(async function test_OS_data() {
  const os = ClientEnvironmentBase.os;
  Assert.notStrictEqual(
    os,
    undefined,
    "OS data should be available in the context"
  );

  equal(os.name, ClientEnvironmentBase.appinfo.OS);
  equal(typeof os.version, "string", "Version is a string");

  equal(os.isLinux, true, "The operating system is Linux");
  equal(os.isWindows, false, "The operating system is not Windows");
  equal(os.isMac, false, "The operating system is not macOS");
});

add_task(async function testLiveTelemetry() {
  // Setup telemetry so we can read from it
  do_get_profile(true);
  await TelemetryController.testSetup();

  equal(
    ClientEnvironmentBase.liveTelemetry.main.environment.system.os.name,
    Services.sysinfo.getProperty("name"),
    "Telemetry data is available"
  );

  Assert.throws(
    () => ClientEnvironmentBase.liveTelemetry.anotherPingType,
    /Live telemetry.*anotherPingType/,
    "Non-main pings should raise an error if accessed"
  );

  // Put things back the way we found them
  await TelemetryController.testShutdown();
});

add_task(function testBuildId() {
  Assert.notStrictEqual(
    ClientEnvironmentBase.appinfo,
    undefined,
    "appinfo should be available in the context"
  );
  Assert.strictEqual(
    typeof ClientEnvironmentBase.appinfo,
    "object",
    "appinfo should be an object"
  );
  Assert.strictEqual(
    typeof ClientEnvironmentBase.appinfo.appBuildID,
    "string",
    "buildId should be a string"
  );
});

add_task(function testLegacyRandomizationId() {
  const pref = "app.normandy.user_id";
  const previous = Services.prefs.prefHasUserValue(pref)
    ? Services.prefs.getCharPref(pref)
    : null;
  try {
    Services.prefs.clearUserPref(pref);
    const id = ClientEnvironmentBase.legacyRandomizationId;
    Assert.ok(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    );
    Assert.equal(Services.prefs.getCharPref(pref), id);
    Assert.equal(ClientEnvironmentBase.legacyRandomizationId, id);

    Services.prefs.setCharPref(pref, "existing-id");
    Assert.equal(ClientEnvironmentBase.legacyRandomizationId, "existing-id");
  } finally {
    if (previous === null) {
      Services.prefs.clearUserPref(pref);
    } else {
      Services.prefs.setCharPref(pref, previous);
    }
  }
});

add_task(async function test_country() {
  Region._setHomeRegion(null, false);
  RegionTestUtils.setNetworkRegion("FR");
  await Region._fetchRegion();

  equal(ClientEnvironmentBase.country, "FR");
});

add_task(async function test_formFactor() {
  const env = ClientEnvironmentBase;

  equal(env.formFactor, "desktop");
});

add_task(async function testTelemetry() {
  // setup
  Services.prefs.setBoolPref("privacy.reduceTimerPrecision", true);
  Services.prefs.setBoolPref("toolkit.telemetry.archive.enabled", true);
  do_get_profile(true);
  await TelemetryController.testReset();

  await TelemetryController.submitExternalPing("testfoo", { foo: 1 });
  await TelemetryController.submitExternalPing("testbar", { bar: 2 });
  const lastPingTime = Date.now();
  await TestUtils.waitForCondition(() => Date.now() > lastPingTime);
  await TelemetryController.submitExternalPing("testfoo", { foo: 3 });

  // Test it can access telemetry
  const telemetry = await ClientEnvironmentBase.telemetry;
  equal(typeof telemetry, "object", "Telemetry is accesible");

  // Test it reads different types of telemetry
  equal(
    telemetry.testfoo.payload.foo,
    3,
    "telemetry filters pull the latest ping from a type"
  );
  equal(
    telemetry.testbar.payload.bar,
    2,
    "telemetry filters pull from submitted telemetry pings"
  );

  await TelemetryController.testShutdown();
  Services.prefs.clearUserPref("privacy.reduceTimerPrecision");
  Services.prefs.clearUserPref("toolkit.telemetry.archive.enabled");
});

add_task(async function testDistribution() {
  // distribution id defaults to "default"
  equal(
    ClientEnvironmentBase.distribution,
    "default",
    "distribution has a default value"
  );

  // distribution id is read from a preference
  Services.prefs
    .getDefaultBranch(null)
    .setCharPref("distribution.id", "funnelcake");
  equal(
    ClientEnvironmentBase.distribution,
    "funnelcake",
    "distribution is read from preferences"
  );
  Services.prefs
    .getDefaultBranch(null)
    .setCharPref("distribution.id", "default");
});

add_task(async function testDoNotTrack() {
  // doNotTrack defaults to false
  ok(!ClientEnvironmentBase.doNotTrack, "doNotTrack has a default value");

  // doNotTrack is read from a preference
  Services.prefs.setBoolPref("privacy.donottrackheader.enabled", true);
  ok(ClientEnvironmentBase.doNotTrack, "doNotTrack is read from preferences");
  Services.prefs.clearUserPref("privacy.donottrackheader.enabled");
});
