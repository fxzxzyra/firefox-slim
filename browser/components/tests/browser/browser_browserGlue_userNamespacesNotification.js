/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PREF_WARN = "security.sandbox.warn_unprivileged_namespaces";

function getNotification() {
  return window.gNotificationBox.getNotificationWithValue(
    "sandbox-unprivileged-namespaces"
  );
}

if (AppConstants.MOZ_SANDBOX) {
  const { SandboxUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/SandboxUtils.sys.mjs"
  );

  add_task(async function test_namespace_warning() {
    const sysInfo = Services.sysinfo.QueryInterface(Ci.nsIWritablePropertyBag2);
    const packaged = sysInfo.getPropertyAsBool("isPackagedApp");
    const namespaces = sysInfo.getPropertyAsBool("hasUserNamespaces");
    const hadPref = Services.prefs.prefHasUserValue(PREF_WARN);
    const warn = Services.prefs.getBoolPref(PREF_WARN);
    getNotification()?.remove();
    try {
      Services.prefs.setBoolPref(PREF_WARN, true);
      sysInfo.setPropertyAsBool("isPackagedApp", false);
      sysInfo.setPropertyAsBool("hasUserNamespaces", false);
      SandboxUtils.maybeWarnAboutMissingUserNamespaces(window);
      const warning = await TestUtils.waitForCondition(
        getNotification,
        "An unpackaged browser without user namespaces warns the user"
      );
      const dismiss = warning.querySelector(".notification-button");
      Assert.ok(dismiss, "The warning can be dismissed permanently");
      await TestUtils.waitForCondition(
        () => !dismiss.disabled,
        "Dismiss enabled"
      );
      dismiss.click();
      Assert.ok(!Services.prefs.getBoolPref(PREF_WARN), "Warnings disabled");
      await TestUtils.waitForCondition(
        () => !getNotification(),
        "Warning closed"
      );
      SandboxUtils.maybeWarnAboutMissingUserNamespaces(window);
      Assert.equal(getNotification(), null, "The warning stays dismissed");

      Services.prefs.setBoolPref(PREF_WARN, true);
      sysInfo.setPropertyAsBool("isPackagedApp", true);
      SandboxUtils.maybeWarnAboutMissingUserNamespaces(window);
      Assert.equal(getNotification(), null, "Packaged browsers do not warn");

      sysInfo.setPropertyAsBool("isPackagedApp", false);
      sysInfo.setPropertyAsBool("hasUserNamespaces", true);
      SandboxUtils.maybeWarnAboutMissingUserNamespaces(window);
      Assert.equal(
        getNotification(),
        null,
        "Available namespaces need no warning"
      );
    } finally {
      getNotification()?.remove();
      sysInfo.setPropertyAsBool("isPackagedApp", packaged);
      sysInfo.setPropertyAsBool("hasUserNamespaces", namespaces);
      if (hadPref) {
        Services.prefs.setBoolPref(PREF_WARN, warn);
      } else {
        Services.prefs.clearUserPref(PREF_WARN);
      }
    }
  });
} else {
  add_task(async function test_no_sandbox_notification() {
    Assert.equal(getNotification(), null, "No sandbox warning");
    await Assert.rejects(
      fetch("resource://gre/modules/SandboxUtils.sys.mjs"),
      /NetworkError when attempting to fetch/,
      "SandboxUtils should not be packaged."
    );
  });
}
