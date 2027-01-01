/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

var { Policy, TelemetryReportingPolicy } = ChromeUtils.importESModule(
  "resource://gre/modules/TelemetryReportingPolicy.sys.mjs"
);

const PREF_BRANCH = "datareporting.policy.";
const PREF_FIRST_RUN = "toolkit.telemetry.reportingpolicy.firstRun";
const PREF_BYPASS_NOTIFICATION =
  PREF_BRANCH + "dataSubmissionPolicyBypassNotification";
const PREF_CURRENT_POLICY_VERSION = PREF_BRANCH + "currentPolicyVersion";
const PREF_ACCEPTED_POLICY_VERSION =
  PREF_BRANCH + "dataSubmissionPolicyAcceptedVersion";
const PREF_ACCEPTED_POLICY_DATE =
  PREF_BRANCH + "dataSubmissionPolicyNotifiedTime";

const TEST_POLICY_VERSION = 37;

/**
 * Wait for a notification to be closed.
 *
 * @param {object} aNotification The notification.
 * @return {Promise} Resolved when the notification is closed.
 */
function promiseWaitForNotificationClose(aNotification) {
  let deferred = Promise.withResolvers();
  waitForNotificationClose(aNotification, deferred.resolve);
  return deferred.promise;
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      [PREF_BYPASS_NOTIFICATION, false],
      [PREF_CURRENT_POLICY_VERSION, TEST_POLICY_VERSION],
      [PREF_FIRST_RUN, false],
      ["telemetry.fog.init_on_shutdown", true],
    ],
    clear: [[PREF_ACCEPTED_POLICY_VERSION], [PREF_ACCEPTED_POLICY_DATE]],
  });

  const { setShowInfobarTimeout } = Policy;
  registerCleanupFunction(() => {
    Policy.setShowInfobarTimeout = setShowInfobarTimeout;
    clearAcceptedPolicy();
    return closeAllNotifications();
  });
  Policy.setShowInfobarTimeout = (callback, timeout) => {
    Assert.equal(timeout, 10000, "Use the subsequent run delay");
    callback();
  };
});

function clearAcceptedPolicy() {
  // Reset the accepted policy.
  Services.prefs.clearUserPref(PREF_ACCEPTED_POLICY_VERSION);
  Services.prefs.clearUserPref(PREF_ACCEPTED_POLICY_DATE);
}

function assertCoherentInitialState() {
  // Make sure that we have a coherent initial state.
  Assert.equal(
    Services.prefs.getIntPref(PREF_ACCEPTED_POLICY_VERSION, 0),
    0,
    "No version should be set on init."
  );
  Assert.equal(
    Services.prefs.getStringPref(PREF_ACCEPTED_POLICY_DATE, ""),
    "",
    "No date should be set on init."
  );
  Assert.ok(
    !TelemetryReportingPolicy.testIsUserNotifiedOfDataReportingPolicy(),
    "User not notified about datareporting policy."
  );
}

add_task(async function test_failed_display_then_retry() {
  TelemetryReportingPolicy.reset();
  clearAcceptedPolicy();

  // Close all the notifications, then try to trigger the data choices infobar.
  await closeAllNotifications();

  assertCoherentInitialState();

  let { appendNotification } = gNotificationBox;
  try {
    gNotificationBox.appendNotification = async () => {
      throw new Error("Notification unavailable");
    };
    Assert.ok(
      !(await Policy.delayedSetup()),
      "Failed display blocks initialization"
    );
  } finally {
    gNotificationBox.appendNotification = appendNotification;
  }
  assertCoherentInitialState();
  Assert.ok(
    !TelemetryReportingPolicy.canUpload(),
    "User should not be allowed to upload."
  );

  // Wait for the infobar to be displayed.
  Assert.ok(await Policy.delayedSetup(), "Retry can display the notification");
  Assert.ok(
    TelemetryReportingPolicy.canUpload(),
    "User should be allowed to upload now."
  );

  // Close the infobar without opening the prefs UI to avoid side effects that
  // change prefs.
  let notifications = gNotificationBox.allNotifications;
  Assert.equal(notifications.length, 1, "One notification present to close");
  let notification = notifications[0];
  let promiseClosed = promiseWaitForNotificationClose(notification);
  notification.close();
  await promiseClosed;

  Assert.equal(
    gNotificationBox.allNotifications.length,
    0,
    "No notifications remain."
  );

  // Check that we are still clear to upload and that the policy data is saved.
  Assert.ok(TelemetryReportingPolicy.canUpload());
  Assert.equal(
    TelemetryReportingPolicy.testIsUserNotifiedOfDataReportingPolicy(),
    true,
    "User notified about datareporting policy."
  );
  Assert.equal(
    Services.prefs.getIntPref(PREF_ACCEPTED_POLICY_VERSION, 0),
    TEST_POLICY_VERSION,
    "Version pref set."
  );
  Assert.greater(
    parseInt(Services.prefs.getStringPref(PREF_ACCEPTED_POLICY_DATE, ""), 10),
    -1,
    "Date pref set."
  );
});

add_task(async function test_multiple_windows() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    TelemetryReportingPolicy.reset();
    clearAcceptedPolicy();
    await Policy.delayedSetup();
    let getNotice = box => box.getNotificationWithValue("data-reporting");
    await TestUtils.waitForCondition(
      () => getNotice(gNotificationBox) && getNotice(win.gNotificationBox)
    );
    let closed = promiseWaitForNotificationClose(getNotice(gNotificationBox));
    getNotice(win.gNotificationBox).close();
    await closed;
    Assert.ok(
      !getNotice(gNotificationBox),
      "Closing one notice dismisses both"
    );
    Assert.ok(TelemetryReportingPolicy.canUpload());
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
