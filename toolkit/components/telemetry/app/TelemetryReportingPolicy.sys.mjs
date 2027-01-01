/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Log } from "resource://gre/modules/Log.sys.mjs";
import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

import { Observers } from "resource://services-common/observers.sys.mjs";
import { TelemetryUtils } from "resource://gre/modules/TelemetryUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  TelemetrySend: "resource://gre/modules/TelemetrySend.sys.mjs",
});

const LOGGER_NAME = "Toolkit.Telemetry";
const LOGGER_PREFIX = "TelemetryReportingPolicy::";

// Oldest year to allow in telemetry policy date preferences. The FHR infobar
// was implemented in 2012 and no dates older than that should be encountered.
const OLDEST_ALLOWED_TELEMETRY_POLICY_ACCEPTANCE_YEAR = 2012;
// Oldest year to allow in terms of use date preferences.
const OLDEST_ALLOWED_TOU_ACCEPTANCE_YEAR = 2025;

const PREF_BRANCH = "datareporting.policy.";

const TOU_ACCEPTED_VERSION_PREF = "termsofuse.acceptedVersion";
const TOU_CURRENT_VERSION_PREF = "termsofuse.currentVersion";
const TOU_MINIMUM_VERSION_PREF = "termsofuse.minimumVersion";
const TOU_ACCEPTED_DATE_PREF = "termsofuse.acceptedDate";

// The following preferences are deprecated and will be purged during the preferences
// migration process.
const DEPRECATED_FHR_PREFS = [
  PREF_BRANCH + "dataSubmissionPolicyAccepted",
  PREF_BRANCH + "dataSubmissionPolicyBypassAcceptance",
  PREF_BRANCH + "dataSubmissionPolicyResponseType",
  PREF_BRANCH + "dataSubmissionPolicyResponseTime",
];

// How much time until we display the data choices notification bar, on the first run.
const NOTIFICATION_DELAY_FIRST_RUN_MSEC = 60 * 1000; // 60s
// Same as above, for the next runs.
const NOTIFICATION_DELAY_NEXT_RUNS_MSEC = 10 * 1000; // 10s

/**
 * This is a policy object used to override behavior within this module.
 * Tests override properties on this object to allow for control of behavior
 * that would otherwise be very hard to cover.
 */
export var Policy = {
  now: () => new Date(),
  setShowInfobarTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearShowInfobarTimeout: id => clearTimeout(id),
  delayedSetup: async () => TelemetryReportingPolicyImpl._delayedSetup(),
};

export var TelemetryReportingPolicy = {
  // The current policy version number. If the version number stored in the prefs
  // is smaller than this, data upload will be disabled until the user is re-notified
  // about the policy changes.
  DEFAULT_DATAREPORTING_POLICY_VERSION: 1,
  // We set the default version as 4 to distinguish it from version numbers used
  // in the original TOU experiments and rollouts
  DEFAULT_TERMS_OF_USE_POLICY_VERSION: 4,
  // Make this value accessible on TelemetryReportingPolicy
  OLDEST_ALLOWED_TOU_ACCEPTANCE_YEAR,

  TOU_ACCEPTED_DATE_PREF,

  /**
   * Setup the policy.
   */
  setup() {
    return TelemetryReportingPolicyImpl.setup();
  },

  /**
   * Shutdown and clear the policy.
   */
  shutdown() {
    return TelemetryReportingPolicyImpl.shutdown();
  },

  /**
   * Check if we are allowed to upload data. In order to submit data both these conditions
   * should be true:
   * - The data submission preference should be true.
   * - The datachoices infobar should have been displayed.
   *
   * @return {boolean} True if we are allowed to upload data, false otherwise.
   */
  canUpload() {
    return TelemetryReportingPolicyImpl.canUpload();
  },

  /**
   * Check if this is the first time the browser ran.
   */
  isFirstRun() {
    return TelemetryReportingPolicyImpl.isFirstRun();
  },

  /**
   * Test only method, restarts the policy.
   */
  reset() {
    return TelemetryReportingPolicyImpl.reset();
  },

  /**
   * Test only method, used to check if the policy should notify in tests.
   */
  testShouldNotify() {
    return TelemetryReportingPolicyImpl._shouldNotifyDataReportingPolicy();
  },

  /**
   * Test only method, used to check if user is notified of the legacy data reporting policy in tests.
   */
  testIsUserNotifiedOfDataReportingPolicy() {
    return TelemetryReportingPolicyImpl.isUserNotifiedOfCurrentPolicy;
  },

  /**
   * Used to check if user has accepted the TOU.
   */
  userHasAcceptedTOU() {
    return TelemetryReportingPolicyImpl.hasUserAcceptedCurrentTOU;
  },

  /**
   * Test only method, used to simulate the infobar being shown in xpcshell tests.
   */
  testInfobarShown() {
    return TelemetryReportingPolicyImpl._userNotified();
  },

  /**
   * Test only method, used to trigger an update of the "first run" state.
   */
  testUpdateFirstRun() {
    TelemetryReportingPolicyImpl._isFirstRun = undefined;
    TelemetryReportingPolicyImpl.isFirstRun();
  },

  /**
   * Test only method, used simulate a notification being in-progress.
   */
  testNotificationInProgress(inProgress) {
    TelemetryReportingPolicyImpl._notificationInProgress = inProgress;
  },

  get termsOfUseAcceptedDate() {
    return TelemetryReportingPolicyImpl.termsOfUseAcceptedDate;
  },

  get minimumPolicyVersion() {
    return TelemetryReportingPolicyImpl.minimumPolicyVersion;
  },

  async ensureUserIsNotified() {
    return TelemetryReportingPolicyImpl.ensureUserIsNotified();
  },
};

var TelemetryReportingPolicyImpl = {
  _logger: null,
  // Keep track of the notification status if user wasn't notified already.
  _notificationInProgress: false,
  // The timer used to show the datachoices notification at startup.
  _startupNotificationTimerId: null,
  // Keep track of the first session state, as the related preference
  // is flipped right after the browser starts.
  _isFirstRun: undefined,
  // Ensure notification flow is idempotent.
  _ensureUserIsNotifiedPromise: undefined,

  _observerRegistered: false,

  get _log() {
    if (!this._logger) {
      this._logger = Log.repository.getLoggerWithMessagePrefix(
        LOGGER_NAME,
        LOGGER_PREFIX
      );
    }

    return this._logger;
  },

  /**
   * Get the date the policy was notified.
   *
   * @return {object} A date object or null on errors.
   */
  get dataSubmissionPolicyNotifiedDate() {
    let prefString = Services.prefs.getStringPref(
      TelemetryUtils.Preferences.AcceptedPolicyDate,
      "0"
    );
    let valueInteger = parseInt(prefString, 10);

    // Bail out if we didn't store any value yet.
    if (valueInteger == 0) {
      this._log.info(
        "get dataSubmissionPolicyNotifiedDate - No date stored yet."
      );
      return null;
    }

    // If an invalid value is saved in the prefs, bail out too.
    if (Number.isNaN(valueInteger)) {
      this._log.error(
        "get dataSubmissionPolicyNotifiedDate - Invalid date stored."
      );
      return null;
    }

    // Make sure the notification date is newer then the oldest allowed date.
    let date = new Date(valueInteger);
    if (date.getFullYear() < OLDEST_ALLOWED_TELEMETRY_POLICY_ACCEPTANCE_YEAR) {
      this._log.error(
        "get dataSubmissionPolicyNotifiedDate - The stored date is too old."
      );
      return null;
    }

    return date;
  },

  /**
   * Set the date the policy was notified.
   *
   * @param {object} aDate A valid date object.
   */
  set dataSubmissionPolicyNotifiedDate(aDate) {
    this._log.trace("set dataSubmissionPolicyNotifiedDate - aDate: " + aDate);

    if (
      !aDate ||
      aDate.getFullYear() < OLDEST_ALLOWED_TELEMETRY_POLICY_ACCEPTANCE_YEAR
    ) {
      this._log.error(
        "set dataSubmissionPolicyNotifiedDate - Invalid notification date."
      );
      return;
    }

    Services.prefs.setStringPref(
      TelemetryUtils.Preferences.AcceptedPolicyDate,
      aDate.getTime().toString()
    );
  },

  /**
   * Get the date the terms of use were accepted.
   *
   * @return {object} A date object or null on errors.
   */
  get termsOfUseAcceptedDate() {
    // For consistency, we use the same method of parsing a stringified
    // timestamp as is used in the legacy data reporting policy flow
    let prefString = Services.prefs.getStringPref(TOU_ACCEPTED_DATE_PREF, "0");
    let valueInteger = parseInt(prefString, 10);

    // Bail out if we didn't store any value yet.
    if (valueInteger == 0) {
      this._log.info("get termsOfUseAcceptedDate - No date stored yet.");
      return null;
    }

    // If an invalid value is saved in the prefs, bail out too.
    if (Number.isNaN(valueInteger)) {
      this._log.error("get termsOfUseAcceptedDate - Invalid date stored.");
      return null;
    }

    // Make sure the notification date is newer then the oldest allowed date.
    let date = new Date(valueInteger);
    if (date.getFullYear() < OLDEST_ALLOWED_TOU_ACCEPTANCE_YEAR) {
      this._log.error(
        "get termsOfUseAcceptedDate - The stored date is too old."
      );
      return null;
    }

    return date;
  },

  /**
   * Set the date the policy was notified.
   *
   * @param {object} aDate A valid date object.
   */
  set termsOfUseAcceptedDate(aDate) {
    this._log.trace("set termsOfUseAcceptedDate - aDate: " + aDate);

    if (!aDate || aDate.getFullYear() < OLDEST_ALLOWED_TOU_ACCEPTANCE_YEAR) {
      this._log.error(
        "set termsOfUseAcceptedDate - Invalid notification date."
      );
      return;
    }

    Services.prefs.setStringPref(
      TOU_ACCEPTED_DATE_PREF,
      aDate.getTime().toString()
    );
  },

  /**
   * Whether submission of data is allowed.
   *
   * This is the master switch for remote server communication. If it is
   * false, we never request upload or deletion.
   */
  get dataSubmissionEnabled() {
    // Default is true because we are opt-out.
    return Services.prefs.getBoolPref(
      TelemetryUtils.Preferences.DataSubmissionEnabled,
      true
    );
  },

  get currentPolicyVersion() {
    return Services.prefs.getIntPref(
      TelemetryUtils.Preferences.CurrentPolicyVersion,
      TelemetryReportingPolicy.DEFAULT_DATAREPORTING_POLICY_VERSION
    );
  },

  /**
   * The current terms of use version.
   *
   * @returns {number}
   * The integer value stored in `TOU_CURRENT_VERSION_PREF`. If that preference
   * is unset or cannot be parsed, falls back to
   * `TelemetryReportingPolicy.DEFAULT_TERMS_OF_USE_POLICY_VERSION`.
   *
   * Falling back to the default ensures we always have a valid version for
   * comparisons.
   */
  get currentTermsOfUseVersion() {
    return Services.prefs.getIntPref(
      TOU_CURRENT_VERSION_PREF,
      TelemetryReportingPolicy.DEFAULT_TERMS_OF_USE_POLICY_VERSION
    );
  },

  /**
   * The minimum policy version which for dataSubmissionPolicyAccepted to
   * to be valid.
   */
  get minimumPolicyVersion() {
    const minPolicyVersion = Services.prefs.getIntPref(
      TelemetryUtils.Preferences.MinimumPolicyVersion,
      1
    );

    // First check if the current channel has a specific minimum policy version. If not,
    // use the general minimum policy version.
    let channel = "";
    try {
      channel = TelemetryUtils.getUpdateChannel();
    } catch (e) {
      this._log.error(
        "minimumPolicyVersion - Unable to retrieve the current channel."
      );
      return minPolicyVersion;
    }
    const channelPref =
      TelemetryUtils.Preferences.MinimumPolicyVersion + ".channel-" + channel;
    return Services.prefs.getIntPref(channelPref, minPolicyVersion);
  },

  /**
   * The minimum terms of use version for a previous acceptance to remain valid.
   */
  get minimumTermsOfUseVersion() {
    return Services.prefs.getIntPref(
      TOU_MINIMUM_VERSION_PREF,
      TelemetryReportingPolicy.DEFAULT_TERMS_OF_USE_POLICY_VERSION
    );
  },

  get dataSubmissionPolicyAcceptedVersion() {
    return Services.prefs.getIntPref(
      TelemetryUtils.Preferences.AcceptedPolicyVersion,
      0
    );
  },

  set dataSubmissionPolicyAcceptedVersion(value) {
    Services.prefs.setIntPref(
      TelemetryUtils.Preferences.AcceptedPolicyVersion,
      value
    );
  },

  get termsOfUseAcceptedVersion() {
    return Services.prefs.getIntPref(TOU_ACCEPTED_VERSION_PREF, 0);
  },

  set termsOfUseAcceptedVersion(value) {
    Services.prefs.setIntPref(TOU_ACCEPTED_VERSION_PREF, value);
  },

  /**
   * Checks to see if the user has been notified about data submission
   *
   * @return {Bool} True if user has been notified and the notification is still valid,
   *         false otherwise.
   */
  get isUserNotifiedOfCurrentPolicy() {
    // If we don't have a sane notification date, the user was not notified yet.
    if (
      !this.dataSubmissionPolicyNotifiedDate ||
      this.dataSubmissionPolicyNotifiedDate.getTime() <= 0
    ) {
      return false;
    }

    // The accepted policy version should not be less than the minimum policy version.
    if (this.dataSubmissionPolicyAcceptedVersion < this.minimumPolicyVersion) {
      return false;
    }

    // Otherwise the user was already notified.
    return true;
  },

  /**
   * Checks to see if the user has accepted the current terms of use
   *
   * @return {Bool} True if user has accepted and the acceptance is still valid,
   *         false otherwise.
   */
  get hasUserAcceptedCurrentTOU() {
    // If we don't have a sane notification date, the user was not notified yet.
    if (!this.termsOfUseAcceptedDate) {
      return false;
    }

    // The accepted terms of use version should not be less than the minimum
    // terms of use version.
    if (this.termsOfUseAcceptedVersion < this.minimumTermsOfUseVersion) {
      return false;
    }

    // Otherwise the user has already accepted.
    return true;
  },

  /**
   * Test only method, restarts the policy.
   */
  reset() {
    this.shutdown();
    this._isFirstRun = undefined;
    this._ensureUserIsNotifiedPromise = undefined;

    return this.setup();
  },

  /**
   * Setup the policy.
   */
  setup() {
    this._log.trace("setup");

    // Migrate the data choices infobar, if needed.
    this._migratePreferences();

    // Update TOU metrics with current state so that its sent in the next
    // metrics ping even if the values don't change.
    this._recordTOUDateTelemetry();
    this._recordTOUVersionTelemetry();

    // Watch for TOU pref changes so our metrics always stay in sync.
    Services.prefs.addObserver(TOU_ACCEPTED_DATE_PREF, this);
    Services.prefs.addObserver(TOU_ACCEPTED_VERSION_PREF, this);

    // Add the event observers.
    if (!this._observerRegistered) {
      Services.obs.addObserver(this, "sessionstore-windows-restored");
      this._observerRegistered = true;
    }
  },

  /**
   * Clean up the reporting policy.
   */
  shutdown() {
    this._log.trace("shutdown");

    this._detachObservers();

    Policy.clearShowInfobarTimeout(this._startupNotificationTimerId);
  },

  /**
   * Detach the observers that were attached during setup.
   */
  _detachObservers() {
    if (this._observerRegistered) {
      Services.obs.removeObserver(this, "sessionstore-windows-restored");
      this._observerRegistered = false;
    }
    Services.prefs.removeObserver(TOU_ACCEPTED_DATE_PREF, this);
    Services.prefs.removeObserver(TOU_ACCEPTED_VERSION_PREF, this);
  },

  /**
   * Check if we are allowed to upload data.
   * Prerequisite: data submission is enabled (this.dataSubmissionEnabled).
   *
   * If a notification is currently in progress, the user should not be allowed
   * to upload data.
   *
   * Otherwise, upload is allowed once the data reporting policy is satisfied.
   *
   * @return {boolean} True if we are allowed to upload data, false otherwise.
   */
  canUpload() {
    // If data submission is disabled, there's no point in showing the infobar. Just
    // forbid to upload.
    if (!this.dataSubmissionEnabled) {
      return false;
    }

    // Wait for the infobar or policy tab notification to be recorded.
    if (this._notificationInProgress) {
      return false;
    }

    return !this._shouldNotifyDataReportingPolicy();
  },

  isFirstRun() {
    if (this._isFirstRun === undefined) {
      this._isFirstRun = Services.prefs.getBoolPref(
        TelemetryUtils.Preferences.FirstRun,
        true
      );
    }
    return this._isFirstRun;
  },

  /**
   * Migrate the data policy preferences, if needed.
   */
  _migratePreferences() {
    // Current prefs are mostly the same than the old ones, except for some deprecated ones.
    for (let pref of DEPRECATED_FHR_PREFS) {
      Services.prefs.clearUserPref(pref);
    }
  },

  /**
   * Determine whether the user should be notified of telemetry policy.
   */
  _shouldNotifyDataReportingPolicy() {
    if (!this.dataSubmissionEnabled) {
      this._log.trace(
        "_shouldNotifyDataReportingPolicy - Data submission disabled by the policy."
      );
      return false;
    }

    // If user already accepted the TOU, we don't need to show the data reporting policy notification.
    if (this.hasUserAcceptedCurrentTOU) {
      this._log.trace(
        "_shouldNotifyDataReportingPolicy - TOU already accepted, no need to notify via legacy data reporting policy."
      );
      return false;
    }

    const bypassNotification = Services.prefs.getBoolPref(
      TelemetryUtils.Preferences.BypassNotification,
      false
    );
    if (this.isUserNotifiedOfCurrentPolicy || bypassNotification) {
      this._log.trace(
        "_shouldNotifyDataReportingPolicy - User already notified or bypassing the policy."
      );
      return false;
    }

    if (this._notificationInProgress) {
      this._log.trace(
        "_shouldNotifyDataReportingPolicy - User not notified, notification already in progress."
      );
      return false;
    }

    return true;
  },

  /**
   * Called when the user is notified with the infobar or otherwise.
   */
  _userNotified() {
    this._log.trace("_userNotified");
    this._recordNotificationData();
    lazy.TelemetrySend.notifyCanUpload();
  },

  _recordTOUDateTelemetry() {
    const date = this.termsOfUseAcceptedDate;
    let formattedDate;
    try {
      // only set the ping if date is a real Date
      if (date instanceof Date) {
        //  PRTime/microseconds expected
        formattedDate = date.getTime() * 1000;
        Glean.termsofuse.date.set(formattedDate);
      }
    } catch (e) {
      this._log.error("Failed to record TOU Glean metrics", e);
    }
  },

  _recordTOUVersionTelemetry() {
    const version = this.termsOfUseAcceptedVersion;
    try {
      Glean.termsofuse.version.set(version);
    } catch (e) {
      this._log.error("Failed to record TOU Version Glean metric", e);
    }
  },

  /**
   * Record date and the version of the accepted policy.
   */
  _recordNotificationData() {
    this._log.trace("_recordNotificationData");
    this.dataSubmissionPolicyNotifiedDate = Policy.now();
    this.dataSubmissionPolicyAcceptedVersion = this.currentPolicyVersion;
    // The user was notified and the notification data saved: the notification
    // is no longer in progress.
    this._notificationInProgress = false;
  },

  /**
   * Try to open the privacy policy in a background tab instead of showing the infobar.
   *
   * @return {Promise<boolean>} Resolves to `true` if the user was notified via
   *                            background tab, `false` if we should fallback to
   *                            an infobar.
   */
  async _openFirstRunPage() {
    if (!this._shouldNotifyDataReportingPolicy()) {
      return false;
    }

    let firstRunPolicyURL = Services.prefs.getStringPref(
      TelemetryUtils.Preferences.FirstRunURL,
      ""
    );
    if (!firstRunPolicyURL) {
      return false;
    }
    firstRunPolicyURL = Services.urlFormatter.formatURL(firstRunPolicyURL);

    const { BrowserWindowTracker } = ChromeUtils.importESModule(
      "resource:///modules/BrowserWindowTracker.sys.mjs"
    );
    let win = BrowserWindowTracker.getTopWindow();

    if (!win) {
      this._log.info(
        "Couldn't find browser window to open first-run page. Falling back to infobar."
      );
      return false;
    }

    return new Promise(resolve => {
      // We'll consider the user notified once the privacy policy has been loaded
      // in a background tab even if that tab hasn't been selected.
      let tab;
      let progressListener = {};
      progressListener.onStateChange = (
        aBrowser,
        aWebProgress,
        aRequest,
        aStateFlags
      ) => {
        if (
          aWebProgress.isTopLevel &&
          tab &&
          tab.linkedBrowser == aBrowser &&
          aStateFlags & Ci.nsIWebProgressListener.STATE_STOP &&
          aStateFlags & Ci.nsIWebProgressListener.STATE_IS_NETWORK
        ) {
          removeListeners();

          let uri = aBrowser.documentURI;
          if (
            uri &&
            !/^about:(blank|neterror|certerror|blocked)/.test(uri.spec)
          ) {
            resolve(true);
          } else {
            this._log.info("Failed to load first-run page.");
            resolve(false);
          }
        }
      };

      let onClose = () => {
        removeListeners();
        resolve(false);
      };
      let removeListeners = () => {
        win.removeEventListener("unload", onClose);
        tab?.removeEventListener("TabClose", onClose);
        win.gBrowser.removeTabsProgressListener(progressListener);
      };

      tab = win.gBrowser.addTab(firstRunPolicyURL, {
        inBackground: true,
        triggeringPrincipal:
          Services.scriptSecurityManager.getSystemPrincipal(),
      });
      win.addEventListener("unload", onClose);
      tab.addEventListener("TabClose", onClose);
      win.gBrowser.addTabsProgressListener(progressListener);
    });
  },

  observe(aSubject, aTopic, aData) {
    if (aTopic == "sessionstore-windows-restored") {
      this._delayedSetup();
    }
    if (aTopic === "nsPref:changed") {
      if (aData === TOU_ACCEPTED_DATE_PREF) {
        this._recordTOUDateTelemetry();
      }
      if (aData === TOU_ACCEPTED_VERSION_PREF) {
        this._recordTOUVersionTelemetry();
      }
    }
  },

  /**
   * Handle initialization/configuration that happens at
   * `sessionstore-windows-restored` time.
   */
  async _delayedSetup() {
    if (this.isFirstRun()) {
      // We're performing the first run, flip firstRun preference for subsequent runs.
      Services.prefs.setBoolPref(TelemetryUtils.Preferences.FirstRun, false);
    }

    return this.ensureUserIsNotified();
  },

  async _waitForUserIsNotified() {
    if (!this._shouldNotifyDataReportingPolicy()) {
      return true;
    }

    Services.prefs.setBoolPref("telemetry.fog.init_on_shutdown", false);
    if (this.isFirstRun()) {
      try {
        if (await this._openFirstRunPage()) {
          this._userNotified();
          return true;
        }
      } catch (e) {
        this._log.error("Failed to open privacy policy tab: " + e);
      }
    }

    const delay = this.isFirstRun()
      ? NOTIFICATION_DELAY_FIRST_RUN_MSEC
      : NOTIFICATION_DELAY_NEXT_RUNS_MSEC;
    await new Promise(resolve => {
      this._startupNotificationTimerId = Policy.setShowInfobarTimeout(
        resolve,
        delay
      );
    });
    if (!this._shouldNotifyDataReportingPolicy()) {
      return true;
    }

    this._notificationInProgress = true;
    try {
      // Each browser window contributes a promise for its own notification.
      let displays = [];
      Observers.notify("datareporting:notify-data-policy:request", displays);
      await Promise.any(displays);
    } catch (error) {
      this._notificationInProgress = false;
      this._log.error("Failed to display data reporting policy", error);
      return false;
    }
    this._userNotified();
    return true;
  },

  /**
   * @return {Promise<boolean>} False if a required notice could not be shown.
   */
  ensureUserIsNotified() {
    this._ensureUserIsNotifiedPromise ??= this._waitForUserIsNotified().then(
      ready => {
        if (ready) {
          Services.prefs.setBoolPref("telemetry.fog.init_on_shutdown", true);
        } else {
          this._ensureUserIsNotifiedPromise = undefined;
        }
        return ready;
      }
    );
    return this._ensureUserIsNotifiedPromise;
  },
};
