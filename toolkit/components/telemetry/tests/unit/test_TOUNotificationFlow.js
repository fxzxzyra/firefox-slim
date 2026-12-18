/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

// Test retained terms-of-use acceptance and telemetry state.

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
});

const { Policy, TelemetryReportingPolicy } = ChromeUtils.importESModule(
  "resource://gre/modules/TelemetryReportingPolicy.sys.mjs"
);

const TOU_ACCEPTED_VERSION_PREF = "termsofuse.acceptedVersion";
const TOU_CURRENT_VERSION_PREF = "termsofuse.currentVersion";

const TOU_ACCEPTED_DATE_PREF = "termsofuse.acceptedDate";

// Some tests in this test file can't outside desktop Firefox because of
// features that aren't included in the build.
const skipIfNotBrowser = () => ({
  skip_if: () => AppConstants.MOZ_BUILD_APP != "browser",
});

function fakeResetAcceptedPolicy() {
  Services.prefs.clearUserPref(TOU_ACCEPTED_DATE_PREF);
  Services.prefs.clearUserPref(TOU_ACCEPTED_VERSION_PREF);
}

add_setup(async function test_setup() {
  // Addon manager needs a profile directory
  do_get_profile(true);
  await loadAddonManager(
    "xpcshell@tests.mozilla.org",
    "XPCShell",
    "1",
    "1.9.2"
  );
  finishAddonManagerStartup();
  fakeIntlReady();

  // Make sure we don't generate unexpected pings due to pref changes.
  await setEmptyPrefWatchlist();

  // Don't bypass the legacy data reporting notifications in this test, we'll
  // fake it.
  Services.prefs.setBoolPref(
    TelemetryUtils.Preferences.BypassNotification,
    false
  );

  await Services.fog.testResetFOG();
  TelemetryReportingPolicy.setup();
});

add_setup(() => {
  // Clean up all potentially modified prefs and reset state after test tasks
  // have run.
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref(TOU_ACCEPTED_DATE_PREF);
    Services.prefs.clearUserPref(TOU_ACCEPTED_VERSION_PREF);

    Services.prefs.clearUserPref(
      "datareporting.policy.dataSubmissionPolicyNotifiedTime"
    );
    Services.prefs.clearUserPref(
      "datareporting.policy.dataSubmissionPolicyAcceptedVersion"
    );
    Services.prefs.clearUserPref(TelemetryUtils.Preferences.BypassNotification);
    Services.prefs.getDefaultBranch(null).deleteBranch("distribution.id");
    TelemetryReportingPolicy.testNotificationInProgress(false);
    TelemetryReportingPolicy.reset();
  });
});

add_task(
  skipIfNotBrowser(),
  async function test_startup_records_tou_telemetry_if_prefs_already_set() {
    const timestamp = Date.now();
    const version = 999;

    Services.prefs.setStringPref(TOU_ACCEPTED_DATE_PREF, timestamp.toString());
    Services.prefs.setIntPref(TOU_ACCEPTED_VERSION_PREF, version);

    TelemetryReportingPolicy.reset();

    const metricVersion = await Glean.termsofuse.version.testGetValue();
    Assert.equal(
      metricVersion,
      version,
      `Glean.termsofuse.version is ${metricVersion} and matches expected ${version}`
    );

    // Compare only seconds
    const rawDate = await Glean.termsofuse.date.testGetValue();
    const metricSec = getDateInSeconds(rawDate);
    const expectedSec = getDateInSeconds(timestamp);
    Assert.equal(
      metricSec,
      expectedSec,
      `Glean.termsofuse.date (in seconds) is ${metricSec} and matches expected ${expectedSec}`
    );

    fakeResetAcceptedPolicy();
  }
);

add_task(async function test_canUpload_unblocked_by_tou_accepted() {
  const cleanup = () => {
    Services.prefs.clearUserPref(TelemetryUtils.Preferences.BypassNotification);
    Services.prefs.clearUserPref("termsofuse.acceptedDate");
    Services.prefs.clearUserPref("termsofuse.acceptedVersion");
    TelemetryReportingPolicy.reset();
  };

  Services.prefs.setBoolPref(
    TelemetryUtils.Preferences.BypassNotification,
    false
  );

  TelemetryReportingPolicy.reset();

  Assert.ok(
    !TelemetryReportingPolicy.canUpload(),
    "Before accepting TOU legacy upload is blocked"
  );

  Assert.ok(
    !Services.prefs.getIntPref(
      "datareporting.policy.dataSubmissionPolicyAcceptedVersion",
      0
    ),
    "Legacy policy flow accepted version not set"
  );

  Assert.ok(
    !Services.prefs.getBoolPref(
      "datareporting.policy.dataSubmissionPolicyNotifiedTime",
      0
    ),
    "Legacy policy flow accepted date not set"
  );

  Services.prefs.setStringPref("termsofuse.acceptedDate", String(Date.now()));
  Services.prefs.setIntPref(
    "termsofuse.acceptedVersion",
    Services.prefs.getIntPref(TOU_CURRENT_VERSION_PREF, 4)
  );

  TelemetryReportingPolicy.reset();

  Assert.ok(
    TelemetryReportingPolicy.userHasAcceptedTOU(),
    "TOU acceptance is recorded"
  );

  Assert.ok(TelemetryReportingPolicy.canUpload(), "Legacy upload allowed");

  cleanup();
});

add_task(async function test_isEligibleOnLinux() {
  const defaultBranch = Services.prefs.getDefaultBranch(null);

  const DISTRO_CASES = [
    ["mozilla-official", true],
    ["mozilla-flatpak", true],
    ["mozilla-rpm", true],
    ["mozilla-deb", true],
    ["mozilla-EMEfree", true],
    ["mozilla139", true],
    ["canonical-002", false],
    ["mint-001", false],
    ["redhat", false],
    ["fedora", false],
    ["", false],
  ];

  for (const [id, expected] of DISTRO_CASES) {
    defaultBranch.setCharPref("distribution.id", id);

    Assert.equal(
      Policy.isEligibleOnLinux(),
      expected,
      `isEligibleOnLinux() is ${expected} for distribution.id "${id}"`
    );
  }

  defaultBranch.deleteBranch("distribution.id");
});
