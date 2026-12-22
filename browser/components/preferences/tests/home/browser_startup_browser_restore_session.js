/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

registerCleanupFunction(() => {
  gBrowser.removeCurrentTab();
});

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.privatebrowsing.autostart", false],
      ["browser.startup.page", 1],
    ],
  });
  await openPreferencesViaOpenPreferencesAPI("home", { leaveOpen: true });
});

add_task(async function test_startup_browser_restore() {
  const win = gBrowser.contentWindow;
  const control = await settingControlRenders("browserRestoreSession", win);
  const checkbox = control.controlEl;

  ok(!control.hidden, "Session restore is available in home settings");
  ok(
    !checkbox.disabled,
    "Session restore is available outside private browsing"
  );
  ok(!checkbox.checked, "Homepage startup does not restore the session");

  async function checkPrivateBrowsingState() {
    Services.prefs.setBoolPref("browser.privatebrowsing.autostart", true);
    await TestUtils.waitForCondition(() => checkbox.disabled);
    ok(
      checkbox.disabled,
      "Permanent private browsing disables session restore"
    );

    Services.prefs.setBoolPref("browser.privatebrowsing.autostart", false);
    await TestUtils.waitForCondition(() => !checkbox.disabled);
    ok(
      !checkbox.disabled,
      "Leaving permanent private browsing restores the option"
    );
  }

  await checkPrivateBrowsingState();

  // Loading the privacy controls must not replace the shared dependency used
  // by the home pane or leave its observers attached to an obsolete setting.
  await win.gotoPref("privacy");
  await win.gotoPref("home");
  await checkPrivateBrowsingState();

  for (const [startupPage, checked] of [
    [0, false],
    [1, false],
    [3, true],
  ]) {
    Services.prefs.setIntPref("browser.startup.page", startupPage);
    await TestUtils.waitForCondition(() => checkbox.checked === checked);
    is(
      checkbox.checked,
      checked,
      `Session restore follows startup mode ${startupPage}`
    );
  }
});
