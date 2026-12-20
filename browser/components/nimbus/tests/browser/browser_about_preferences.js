"use strict";

const OPT_OUT_PREF = "app.shield.optoutstudies.enabled";
const TELEMETRY_UPLOAD_PREF = "datareporting.healthreport.uploadEnabled";

function withPrivacyPrefs() {
  return function (testFunc) {
    return async args =>
      BrowserTestUtils.withNewTab(
        "about:preferences#permissionsData",
        async browser => testFunc({ ...args, browser })
      );
  };
}

async function getStudyControl(browser, id) {
  let control;
  await BrowserTestUtils.waitForCondition(() => {
    control = browser.contentDocument.getElementById(`setting-control-${id}`);
    return !!control?.controlEl;
  });
  await control.updateComplete;
  return control.controlEl;
}

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, true],
      [TELEMETRY_UPLOAD_PREF, true],
    ],
  }),
  withPrivacyPrefs(),
  async function testCheckedOnLoad({ browser }) {
    const checkbox = await getStudyControl(browser, "optOutStudiesEnabled");
    ok(
      checkbox.checked,
      "Opt-out checkbox is checked on load when the pref is true"
    );
  }
);

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, true],
      [TELEMETRY_UPLOAD_PREF, false],
    ],
  }),
  withPrivacyPrefs(),
  async function testCheckedOnLoadWithTelemetryDisabled({ browser }) {
    const checkbox = await getStudyControl(browser, "optOutStudiesEnabled");
    ok(
      !checkbox.checked,
      "Opt-out checkbox is not checked on load when telemetry is disabled."
    );
    ok(
      checkbox.disabled,
      "Opt-out checkbox is disabled on load when telemetry is disabled."
    );
  }
);

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, false],
      [TELEMETRY_UPLOAD_PREF, true],
    ],
  }),
  withPrivacyPrefs(),
  async function testUncheckedOnLoad({ browser }) {
    const checkbox = await getStudyControl(browser, "optOutStudiesEnabled");
    ok(
      !checkbox.checked,
      "Opt-out checkbox is unchecked on load when the pref is false"
    );
  }
);

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, true],
      [TELEMETRY_UPLOAD_PREF, true],
    ],
  }),
  withPrivacyPrefs(),
  async function testCheckboxes({ browser }) {
    const optOutCheckbox = await getStudyControl(
      browser,
      "optOutStudiesEnabled"
    );

    optOutCheckbox.click();
    await BrowserTestUtils.waitForCondition(
      () => !Services.prefs.getBoolPref(OPT_OUT_PREF)
    );
    ok(
      !Services.prefs.getBoolPref(OPT_OUT_PREF),
      "Unchecking the opt-out checkbox sets the pref to false."
    );
    optOutCheckbox.click();
    await BrowserTestUtils.waitForCondition(() =>
      Services.prefs.getBoolPref(OPT_OUT_PREF)
    );
    ok(
      Services.prefs.getBoolPref(OPT_OUT_PREF),
      "Checking the opt-out checkbox sets the pref to true."
    );
  }
);

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, true],
      [TELEMETRY_UPLOAD_PREF, true],
    ],
  }),
  withPrivacyPrefs(),
  async function testPrefWatchers({ browser }) {
    const optOutCheckbox = await getStudyControl(
      browser,
      "optOutStudiesEnabled"
    );

    Services.prefs.setBoolPref(OPT_OUT_PREF, false);
    await BrowserTestUtils.waitForCondition(() => !optOutCheckbox.checked);
    ok(
      !optOutCheckbox.checked,
      "Disabling the opt-out pref unchecks the opt-out checkbox."
    );
    Services.prefs.setBoolPref(OPT_OUT_PREF, true);
    await BrowserTestUtils.waitForCondition(() => optOutCheckbox.checked);
    ok(
      optOutCheckbox.checked,
      "Enabling the opt-out pref checks the opt-out checkbox."
    );
  }
);

decorate_task(
  withPrefEnv({
    set: [
      [OPT_OUT_PREF, true],
      [TELEMETRY_UPLOAD_PREF, true],
      ["nimbus.enabled", true],
    ],
  }),
  withPrivacyPrefs(),
  async function testViewStudiesLink({ browser }) {
    const control = await getStudyControl(browser, "viewShieldStudies");
    const link = control.shadowRoot.querySelector("a");
    ok(link, "The study list is available from data collection settings");
    const opened = BrowserTestUtils.waitForNewTab(gBrowser, "about:studies");
    // The enabled a11y check does not handle this shadow-root anchor.
    AccessibilityUtils.setEnv({ mustBeEnabled: false });
    try {
      link.click();
    } finally {
      AccessibilityUtils.resetEnv();
    }
    const tab = await opened;
    try {
      is(
        tab.linkedBrowser.currentURI.spec,
        "about:studies",
        "The study link opens the study list"
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
);
