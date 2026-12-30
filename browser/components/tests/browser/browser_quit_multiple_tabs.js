/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Ensure that when different combinations of warnings are enabled,
 * quitting produces the correct warning (if any), and the checkbox
 * is also correct.
 */
add_task(async function test_check_right_prompt() {
  let tests = [
    {
      warnOnQuitShortcut: true,
      warnOnClose: false,
      expectedDialog: "shortcut",
      messageSuffix: "with shortcut but no tabs warning",
    },
    {
      warnOnQuitShortcut: false,
      warnOnClose: true,
      expectedDialog: "tabs",
      messageSuffix: "with tabs but no shortcut warning",
    },
    {
      warnOnQuitShortcut: false,
      warnOnClose: false,
      messageSuffix: "with no warning",
      expectedDialog: null,
    },
    {
      warnOnQuitShortcut: true,
      warnOnClose: true,
      messageSuffix: "with both warnings",
      expectedDialog: "shortcut",
    },
  ];
  let tab = BrowserTestUtils.addTab(gBrowser);

  const shortcutPref = "browser.warnOnQuitShortcut";
  const tabsPref = "browser.tabs.warnOnClose";
  let dialogOpened = false;
  function setDialogOpened() {
    dialogOpened = true;
  }
  Services.obs.addObserver(setDialogOpened, "common-dialog-loaded");
  for (let {
    warnOnClose,
    warnOnQuitShortcut,
    expectedDialog,
    messageSuffix,
  } of tests) {
    dialogOpened = false;
    let promise = null;
    await SpecialPowers.pushPrefEnv({
      set: [
        ["browser.warnOnQuit", true],
        [tabsPref, warnOnClose],
        [shortcutPref, warnOnQuitShortcut],
      ],
    });
    if (expectedDialog) {
      promise = BrowserTestUtils.promiseAlertDialog("cancel");
    }
    is(
      !canQuitApplication(undefined, "shortcut"),
      !!expectedDialog,
      `canQuitApplication ${
        expectedDialog ? "should" : "should not"
      } block ${messageSuffix}.`
    );
    await promise;
    is(
      dialogOpened,
      !!expectedDialog,
      `Should ${
        expectedDialog ? "" : "not "
      }have opened a dialog ${messageSuffix}.`
    );

    if (expectedDialog) {
      let confirmed = BrowserTestUtils.promiseAlertDialog("", undefined, {
        callback(win) {
          let dialog = win.document.getElementById("commonDialog");
          let checkbox = dialog.querySelector("checkbox");
          ok(checkbox.checked, "The warning is enabled by default");
          checkbox.click();
          dialog.getButton("accept").click();
        },
      });
      ok(canQuitApplication(undefined, "shortcut"), "Confirm allows quitting");
      await confirmed;
      is(
        Services.prefs.getBoolPref(shortcutPref),
        warnOnQuitShortcut && expectedDialog != "shortcut",
        `Shortcut warning after confirmation ${messageSuffix}`
      );
      is(
        Services.prefs.getBoolPref(tabsPref),
        warnOnClose && expectedDialog != "tabs",
        `Multiple-tab warning after confirmation ${messageSuffix}`
      );
    }
    await SpecialPowers.popPrefEnv();
  }
  Services.obs.removeObserver(setDialogOpened, "common-dialog-loaded");
  BrowserTestUtils.removeTab(tab);
});
