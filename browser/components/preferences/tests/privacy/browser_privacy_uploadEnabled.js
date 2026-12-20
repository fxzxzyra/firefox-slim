/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const PREF_UPLOAD_ENABLED = "datareporting.healthreport.uploadEnabled";

add_task(async function test_updatePageFromPref() {
  if (!AppConstants.MOZ_TELEMETRY_REPORTING) {
    return;
  }

  await SpecialPowers.pushPrefEnv({
    set: [[PREF_UPLOAD_ENABLED, false]],
  });
  await openPreferencesViaOpenPreferencesAPI("panePermissionsData", {
    leaveOpen: true,
  });
  const tab = gBrowser.selectedTab;
  try {
    const control = await settingControlRenders(
      "submitHealthReportBox",
      tab.linkedBrowser.contentWindow
    );
    Assert.ok(
      !control.controlEl.checked,
      "The control reflects disabled upload on load"
    );

    Services.prefs.setBoolPref(PREF_UPLOAD_ENABLED, true);
    await BrowserTestUtils.waitForCondition(() => control.controlEl?.checked);
    Assert.ok(
      control.controlEl.checked,
      "An external preference change updates the control"
    );

    synthesizeClick(control.controlEl);
    await BrowserTestUtils.waitForCondition(
      () => !Services.prefs.getBoolPref(PREF_UPLOAD_ENABLED)
    );
    await BrowserTestUtils.waitForCondition(() => !control.controlEl?.checked);
    Assert.ok(
      !Services.prefs.getBoolPref(PREF_UPLOAD_ENABLED),
      "The control can disable upload again"
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
    await SpecialPowers.popPrefEnv();
  }
});
