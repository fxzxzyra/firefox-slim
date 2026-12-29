/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests that we can open the migration dialog in an about:preferences
 * HTML5 dialog when calling MigrationUtils.showMigrationWizard within a
 * tabbrowser window execution context.
 */
add_task(async function test_migration_dialog_open_in_tab_dialog_box() {
  let migrationDialogPromise = waitForMigrationWizardDialogTab();
  MigrationUtils.showMigrationWizard(window, {});
  let prefsBrowser = await migrationDialogPromise;
  let dialog = prefsBrowser.contentDocument.querySelector(
    "#migrationWizardDialog"
  );

  Assert.ok(dialog.open, "The migration dialog is open in preferences");
  let dialogClosed = BrowserTestUtils.waitForEvent(dialog, "close");
  await BrowserTestUtils.synthesizeKey("VK_ESCAPE", {}, prefsBrowser);
  await dialogClosed;
  Assert.ok(!dialog.open, "Escape dismissed the dialog");
  BrowserTestUtils.startLoadingURIString(prefsBrowser, "about:blank");
  await BrowserTestUtils.browserLoaded(prefsBrowser, {
    wantLoad: "about:blank",
  });
});

/**
 * Tests that we can open the migration dialog in a stand-alone window
 * when calling MigrationUtils.showMigrationWizard with a null opener
 * argument, or a non-tabbrowser window context.
 */
add_task(async function test_migration_dialog_open_in_xul_window() {
  let firstWindowOpened = BrowserTestUtils.domWindowOpened();
  MigrationUtils.showMigrationWizard(null, {});
  let firstDialogWin = await firstWindowOpened;

  await BrowserTestUtils.waitForEvent(firstDialogWin, "MigrationWizard:Ready");

  // Now open a second migration dialog, using the first as the window
  // argument.

  let secondWindowOpened = BrowserTestUtils.domWindowOpened();
  MigrationUtils.showMigrationWizard(firstDialogWin, {});
  let secondDialogWin = await secondWindowOpened;

  await BrowserTestUtils.waitForEvent(secondDialogWin, "MigrationWizard:Ready");

  Assert.notEqual(firstDialogWin, secondDialogWin);
  for (let dialogWin of [firstDialogWin, secondDialogWin]) {
    Assert.equal(dialogWin.document.documentURI, DIALOG_URL);
    let dialogClosed = BrowserTestUtils.domWindowClosed(dialogWin);
    dialogWin.close();
    await dialogClosed;
  Assert.ok(!dialog.open, "Escape dismissed the dialog");
  }
});
