/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Ensure that the buttons are ordered as expected, and that the
 * "Close current tab" button actually closes the current tab.
 */
add_task(async function test_close_current_tab() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.warnOnQuitShortcut", true],
      ["browser.warnOnQuit", true],
    ],
  });

  const originalTab = gBrowser.selectedTab;
  const tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  const dialogClosed = BrowserTestUtils.promiseAlertDialog("", undefined, {
    callback(win) {
      const dialog = win.document.getElementById("commonDialog");
      const buttons = dialog.buttonBox.getElementsByTagName("button");
      is(buttons[2], dialog.getButton("cancel"), "Cancel is the third button");
      dialog.getButton("extra1").click();
    },
  });

  ok(!canQuitApplication(undefined, "shortcut"), "Closing a tab cancels quit");
  await dialogClosed;
  await TestUtils.waitForCondition(
    () => !tab.isConnected,
    "The current tab should be removed"
  );
  ok(originalTab.isConnected, "The original tab should remain open");
});
