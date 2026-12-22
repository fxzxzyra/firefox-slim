/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests the "Import Data" button in the "Import Browser Data" section of
 * the General pane of about:preferences launches the Migration Wizard.
 */
add_task(async function test_open_migration_wizard() {
  const BUTTON_ID = "data-migration";

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:preferences#general" },
    async function (browser) {
      await TestUtils.waitForCondition(
        () => browser.contentDocument.getElementById(BUTTON_ID),
        "The import control is ready"
      );
      let button = browser.contentDocument.getElementById(BUTTON_ID);

      let wizardReady = BrowserTestUtils.waitForEvent(
        browser.contentWindow,
        "MigrationWizard:Ready"
      );
      button.click();
      await wizardReady;
      const dialog = browser.contentDocument.getElementById(
        "migrationWizardDialog"
      );
      Assert.ok(dialog.open, "The import dialog is open");
      Assert.equal(
        dialog.firstElementChild.getAttribute("entrypoint"),
        String(MigrationUtils.MIGRATION_ENTRYPOINTS.PREFERENCES),
        "The settings action preserves its migration entrypoint"
      );
    }
  );
});

add_task(async function test_menu_migration_route() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:robots" },
    async () => {
      const ready = BrowserTestUtils.waitForEvent(
        window,
        "MigrationWizard:Ready"
      );
      await MigrationUtils.showMigrationWizard(window, {
        entrypoint: MigrationUtils.MIGRATION_ENTRYPOINTS.FILE_MENU,
      });
      await ready;
      const tab = gBrowser.selectedTab;
      try {
        const dialog = tab.linkedBrowser.contentDocument.getElementById(
          "migrationWizardDialog"
        );
        Assert.ok(dialog.open, "The menu opens the import dialog in settings");
        Assert.equal(
          dialog.firstElementChild.getAttribute("entrypoint"),
          String(MigrationUtils.MIGRATION_ENTRYPOINTS.FILE_MENU),
          "The routed action preserves the caller's migration entrypoint"
        );
      } finally {
        BrowserTestUtils.removeTab(tab);
      }
    }
  );
});

add_task(async function test_migration_route_closes_temporary_settings_tab() {
  const ready = BrowserTestUtils.waitForEvent(window, "MigrationWizard:Ready");
  const tab = await openPrefsTab("general-migrate-autoclose");
  await ready;
  const dialog = tab.linkedBrowser.contentDocument.getElementById(
    "migrationWizardDialog"
  );
  Assert.ok(dialog.open, "The temporary settings tab shows the import dialog");
  const closed = BrowserTestUtils.waitForTabClosing(tab);
  dialog.close();
  await closed;
});
