/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const HOMEPAGE_PREF = "browser.startup.homepage";

const DEFAULT_HOMEPAGE_URL = "chrome://browser/content/blanktab.html";

add_task(async function test_restore_defaults_button_resets_both_settings() {
  await SpecialPowers.pushPrefEnv({
    set: [[HOMEPAGE_PREF, "https://example.com"]],
  });

  let { win, tab } = await openHomePreferences();

  let restoreDefaultsControl = await settingControlRenders(
    "homepageRestoreDefaults",
    win
  );
  let button = restoreDefaultsControl.controlEl;

  ok(!button.disabled, "Restore defaults button is initially enabled");

  button.click();

  await TestUtils.waitForCondition(
    () => Services.prefs.getStringPref(HOMEPAGE_PREF) === DEFAULT_HOMEPAGE_URL,
    "Wait for prefs to be reset to defaults"
  );

  is(
    Services.prefs.getStringPref(HOMEPAGE_PREF),
    DEFAULT_HOMEPAGE_URL,
    "Homepage pref reset to default"
  );

  await TestUtils.waitForCondition(
    () => button.disabled,
    "Wait for button to become disabled"
  );

  ok(
    button.disabled,
    "Restore defaults button is disabled after resetting to defaults"
  );

  let homepageNewWindowsControl = await settingControlRenders(
    "homepageNewWindows",
    win
  );
  let select = homepageNewWindowsControl.controlEl;
  let nativeSelect = select.inputEl;

  is(
    nativeSelect.value,
    "blank",
    "Homepage dropdown reset to 'blank' after restore"
  );

  let homepageNewTabsControl = await settingControlRenders(
    "homepageNewTabs",
    win
  );
  let newTabsSelect = homepageNewTabsControl.controlEl;
  let newTabsNativeSelect = newTabsSelect.inputEl;

  is(
    newTabsNativeSelect.value,
    "blank",
    "New tabs dropdown reset to 'blank' after restore"
  );

  await BrowserTestUtils.removeTab(tab);
});
