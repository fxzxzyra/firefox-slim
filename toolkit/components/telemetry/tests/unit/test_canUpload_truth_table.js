/* This Source Code Form is subject to the terms of the Mozilla Public License,
 * v. 2.0. If a copy of the MPL was not distributed with this file, You can
 * obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { Policy, TelemetryReportingPolicy } = ChromeUtils.importESModule(
  "resource://gre/modules/TelemetryReportingPolicy.sys.mjs"
);

const TOU_ACCEPTED_VERSION_PREF = "termsofuse.acceptedVersion";
const TOU_ACCEPTED_DATE_PREF = "termsofuse.acceptedDate";
const TOU_MINIMUM_VERSION_PREF = "termsofuse.minimumVersion";
const TOU_BYPASS_NOTIFICATION_PREF = "termsofuse.bypassNotification";
const TOU_PREF_MIGRATION_CHECK = "browser.termsofuse.prefMigrationCheck";
const MINIMUM_TOU_VERSION = 900;
const OLD_ACCEPTANCE_DATE = String(Date.UTC(2000, 0, 1));
const POLICY_PREFS = [
  TOU_ACCEPTED_VERSION_PREF,
  TOU_ACCEPTED_DATE_PREF,
  TOU_MINIMUM_VERSION_PREF,
  TOU_BYPASS_NOTIFICATION_PREF,
  TOU_PREF_MIGRATION_CHECK,
  TelemetryUtils.Preferences.FirstRun,
  TelemetryUtils.Preferences.BypassNotification,
  TelemetryUtils.Preferences.AcceptedPolicyVersion,
  TelemetryUtils.Preferences.AcceptedPolicyDate,
  TelemetryUtils.Preferences.DataSubmissionEnabled,
];

const ROWS = [
  { name: "not notified", allowed: false },
  { name: "notification bypass", bypass: true, allowed: true },
  { name: "current notification", notified: true, allowed: true },
  {
    name: "notification has an invalid date",
    notified: true,
    invalidNotificationDate: true,
    allowed: false,
  },
  {
    name: "notification date is too old",
    notified: true,
    oldNotificationDate: true,
    allowed: false,
  },
  {
    name: "notification version is below minimum",
    notified: true,
    outdatedNotification: true,
    allowed: false,
  },
  { name: "current terms accepted", acceptedTOU: true, allowed: true },
  {
    name: "terms acceptance has an invalid date",
    acceptedTOU: true,
    invalidTOUDate: true,
    allowed: false,
  },
  {
    name: "terms acceptance date is too old",
    acceptedTOU: true,
    oldTOUDate: true,
    allowed: false,
  },
  {
    name: "terms version is below minimum",
    acceptedTOU: true,
    outdatedTOU: true,
    allowed: false,
  },
  {
    name: "notification bypass with invalid terms acceptance",
    acceptedTOU: true,
    invalidTOUDate: true,
    bypass: true,
    allowed: true,
  },
  {
    name: "current notification with outdated terms",
    acceptedTOU: true,
    outdatedTOU: true,
    notified: true,
    allowed: true,
  },
];

function clearPolicyPrefs() {
  for (const pref of POLICY_PREFS) {
    Services.prefs.clearUserPref(pref);
  }
}

add_setup(function () {
  do_get_profile();
  TelemetryReportingPolicy.setup();
  registerCleanupFunction(() => {
    TelemetryReportingPolicy.testNotificationInProgress(false);
    TelemetryReportingPolicy.shutdown();
    clearPolicyPrefs();
  });
});

add_task(function test_canUpload_truth_table() {
  for (const row of ROWS) {
    for (const submissionEnabled of [false, true]) {
      for (const notificationInProgress of [false, true]) {
        clearPolicyPrefs();
        Services.prefs.setIntPref(
          TOU_MINIMUM_VERSION_PREF,
          MINIMUM_TOU_VERSION
        );
        Services.prefs.setBoolPref(
          TelemetryUtils.Preferences.DataSubmissionEnabled,
          submissionEnabled
        );
        Services.prefs.setBoolPref(
          TelemetryUtils.Preferences.BypassNotification,
          !!row.bypass
        );
        if (row.notified) {
          const date = row.oldNotificationDate
            ? OLD_ACCEPTANCE_DATE
            : String(Date.now());
          Services.prefs.setStringPref(
            TelemetryUtils.Preferences.AcceptedPolicyDate,
            row.invalidNotificationDate ? "invalid" : date
          );
          Services.prefs.setIntPref(
            TelemetryUtils.Preferences.AcceptedPolicyVersion,
            TelemetryReportingPolicy.minimumPolicyVersion -
              (row.outdatedNotification ? 1 : 0)
          );
        }
        if (row.acceptedTOU) {
          const date = row.oldTOUDate
            ? OLD_ACCEPTANCE_DATE
            : String(Date.now());
          Services.prefs.setStringPref(
            TOU_ACCEPTED_DATE_PREF,
            row.invalidTOUDate ? "invalid" : date
          );
          Services.prefs.setIntPref(
            TOU_ACCEPTED_VERSION_PREF,
            MINIMUM_TOU_VERSION - (row.outdatedTOU ? 1 : 0)
          );
        }
        TelemetryReportingPolicy.testNotificationInProgress(
          notificationInProgress
        );
        Assert.equal(
          TelemetryReportingPolicy.canUpload(),
          submissionEnabled && !notificationInProgress && row.allowed,
          `${row.name}, submission=${submissionEnabled}, notification=${notificationInProgress}`
        );
      }
    }
  }
});

add_task(async function test_notification_bypass_migration() {
  clearPolicyPrefs();
  TelemetryReportingPolicy.testNotificationInProgress(false);
  Services.prefs.setBoolPref(
    TelemetryUtils.Preferences.DataSubmissionEnabled,
    true
  );
  Services.prefs.setBoolPref(
    TelemetryUtils.Preferences.BypassNotification,
    true
  );

  await Policy.delayedSetup();

  Assert.equal(Services.prefs.getBoolPref(TOU_BYPASS_NOTIFICATION_PREF), true);
  Assert.equal(Services.prefs.getBoolPref(TOU_PREF_MIGRATION_CHECK), true);
  Assert.equal(TelemetryReportingPolicy.canUpload(), true);
});
