/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function assertExtensionsProgressState(wizard, state) {
  const shadow = wizard.openOrClosedShadowRoot;
  const page = `page-${MigrationWizardConstants.PAGES.PROGRESS}`;
  Assert.equal(shadow.querySelector("#wizard-deck").selectedViewName, page);

  const group = shadow.querySelector(
    `div[name="${page}"] .resource-progress-group[data-resource-type="EXTENSIONS"]`
  );
  Assert.ok(!group.hidden, "Extension migration results are shown");
  Assert.equal(
    group.querySelector(".progress-icon").getAttribute("state"),
    state
  );

  const supportLink = group.querySelector(".support-text");
  const addonsLink = group.querySelector("#extensions-success-link");
  if (state == "warning") {
    Assert.equal(
      supportLink.href,
      Services.urlFormatter.formatURLPref("extensions.getAddons.link.url")
    );
    // Exercise the link without contacting the add-ons site.
    supportLink.href = "data:text/html,";
    await openMigrationLink(supportLink);
    return;
  }

  if (state == "info") {
    Assert.equal(
      supportLink.href,
      Services.urlFormatter.formatURLPref("app.support.baseURL") +
        "import-data-another-browser"
    );
  } else {
    Assert.ok(!supportLink.hasAttribute("href"), "No help link on full success");
  }
  Assert.equal(addonsLink.href, "about:addons");
  await openMigrationLink(addonsLink);
}

async function openMigrationLink(link) {
  const opened = BrowserTestUtils.waitForNewTab(gBrowser, link.href);
  EventUtils.synthesizeMouseAtCenter(link, {}, link.documentGlobal);
  BrowserTestUtils.removeTab(await opened);
}

/**
 * Checks the case where no extensions were matched.
 */
add_task(async function test_extension_migration_no_matched_extensions() {
  let migration = waitForTestMigration(
    [MigrationUtils.resourceTypes.EXTENSIONS],
    [MigrationUtils.resourceTypes.EXTENSIONS],
    InternalTestingProfileMigrator.testProfile,
    [MigrationUtils.resourceTypes.EXTENSIONS],
    3 /* totalExtensions */,
    0 /* matchedExtensions */
  );

  await withMigrationWizardDialog(async prefsWin => {
    let dialogBody = prefsWin.document.body;
    let wizard = dialogBody.querySelector("migration-wizard");

    let wizardDone = BrowserTestUtils.waitForEvent(
      wizard,
      "MigrationWizard:DoneMigration"
    );
    await selectResourceTypesAndStartMigration(wizard, [
      MigrationWizardConstants.DISPLAYED_RESOURCE_TYPES.EXTENSIONS,
    ]);
    await migration;
    await wizardDone;
    await assertExtensionsProgressState(wizard, "warning");
  });
});

/**
 * Checks the case where some but not all extensions were matched.
 */
add_task(
  async function test_extension_migration_partially_matched_extensions() {
    const TOTAL_EXTENSIONS = 3;
    const TOTAL_MATCHES = 1;

    let migration = waitForTestMigration(
      [MigrationUtils.resourceTypes.EXTENSIONS],
      [MigrationUtils.resourceTypes.EXTENSIONS],
      InternalTestingProfileMigrator.testProfile,
      [],
      TOTAL_EXTENSIONS,
      TOTAL_MATCHES
    );

    await withMigrationWizardDialog(async prefsWin => {
      let dialogBody = prefsWin.document.body;
      let wizard = dialogBody.querySelector("migration-wizard");

      let wizardDone = BrowserTestUtils.waitForEvent(
        wizard,
        "MigrationWizard:DoneMigration"
      );
      await selectResourceTypesAndStartMigration(wizard, [
        MigrationWizardConstants.DISPLAYED_RESOURCE_TYPES.EXTENSIONS,
      ]);
      await migration;
      await wizardDone;
      await assertExtensionsProgressState(wizard, "info");
    });
  }
);

/**
 * Checks the case where all extensions were matched.
 */
add_task(async function test_extension_migration_fully_matched_extensions() {
  const TOTAL_EXTENSIONS = 15;
  const TOTAL_MATCHES = TOTAL_EXTENSIONS;

  let migration = waitForTestMigration(
    [MigrationUtils.resourceTypes.EXTENSIONS],
    [MigrationUtils.resourceTypes.EXTENSIONS],
    InternalTestingProfileMigrator.testProfile,
    [],
    TOTAL_EXTENSIONS,
    TOTAL_MATCHES
  );

  await withMigrationWizardDialog(async prefsWin => {
    let dialogBody = prefsWin.document.body;
    let wizard = dialogBody.querySelector("migration-wizard");

    let wizardDone = BrowserTestUtils.waitForEvent(
      wizard,
      "MigrationWizard:DoneMigration"
    );
    await selectResourceTypesAndStartMigration(wizard, [
      MigrationWizardConstants.DISPLAYED_RESOURCE_TYPES.EXTENSIONS,
    ]);
    await migration;
    await wizardDone;
    await assertExtensionsProgressState(wizard, "success");
  });
});
