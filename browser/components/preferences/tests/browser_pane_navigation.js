/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(3);

/**
 * An unknown category with no matching navigation button
 * falls back to the first-available pane without throwing.
 */
add_task(async function test_unknown_category_fallback() {
  let prefs = await openPreferencesViaOpenPreferencesAPI("nonexistent-blah", {
    leaveOpen: true,
  });
  let doc = gBrowser.contentDocument;

  isnot(
    prefs.selectedPane,
    "paneNonexistent",
    "unknown category does not become the selected pane"
  );
  isnot(doc.location.hash, "#nonexistent", "hash is not the unknown category");
  // The page must still be functional — a visible pane is selected.
  ok(
    doc.querySelector("setting-pane:not([hidden])") ||
      doc.querySelector(".pane-container:not([hidden])"),
    "a visible pane is shown after unknown-category fallback"
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

/**
 * Opening about:preferences with a subcategory in the URL (not via
 * openPreferences()) resolves through the same routing path.
 */
add_task(async function test_hash_url_navigation() {
  let initialized = TestUtils.topicObserved(
    "preferences-MaybeCategoriesInitializedSLOW"
  );
  let tab = await BrowserTestUtils.addTab(
    gBrowser,
    "about:preferences#privacy-etpStatus"
  );
  gBrowser.selectedTab = tab;
  let browser = gBrowser.selectedBrowser;

  await BrowserTestUtils.waitForEvent(browser, "Initialized", true);
  if (browser.contentDocument.readyState !== "complete") {
    await BrowserTestUtils.waitForEvent(browser.contentWindow, "load");
  }
  await initialized;

  let doc = browser.contentDocument;
  let win = browser.contentWindow;

  is(
    win.gLastCategory.category,
    "panePrivacy",
    "gLastCategory.category is panePrivacy after subcategory navigation"
  );
  is(doc.location.hash, "#privacy", "hash resolved to #privacy");

  BrowserTestUtils.removeTab(tab);
});

/**
 * general-migrate and general-migrate-autoclose route to the general
 * pane and open the migration wizard via the paneshown listener.
 */
add_task(async function test_migration_wizard_dispatch() {
  for (let arg of ["general-migrate", "general-migrate-autoclose"]) {
    let initialized = TestUtils.topicObserved(
      "preferences-MaybeCategoriesInitializedSLOW"
    );

    let tab = await BrowserTestUtils.addTab(
      gBrowser,
      `about:preferences#${arg}`
    );
    gBrowser.selectedTab = tab;
    let browser = gBrowser.selectedBrowser;

    // Pre-register so we catch the event regardless of when the actor's
    // GetAvailableMigrators query resolves — removing the tab before
    // MigrationWizard:Ready fires destroys the actor mid-query.
    let migrationReady = BrowserTestUtils.waitForEvent(
      browser,
      "MigrationWizard:Ready",
      true
    );

    await BrowserTestUtils.waitForEvent(browser, "Initialized", true);
    if (browser.contentDocument.readyState !== "complete") {
      await BrowserTestUtils.waitForEvent(browser.contentWindow, "load");
    }
    await initialized;

    let doc = browser.contentDocument;

    await TestUtils.waitForCondition(
      () => doc.getElementById("migrationWizardDialog").open,
      `${arg}: migration wizard dialog opens`
    );
    await migrationReady;
    let win = browser.contentWindow;

    is(
      win.gLastCategory.category,
      "paneGeneral",
      `${arg}: routed to general pane`
    );
    ok(
      doc.getElementById("migrationWizardDialog").open,
      `${arg}: migration wizard dialog is open`
    );

    BrowserTestUtils.removeTab(tab);
  }
});

/**
 * A paneXxx-prefixed name passed to openPreferences is normalised to
 * the friendly form.  The hash must be written without the "pane" prefix.
 */
add_task(async function test_paneXxx_prefix_normalization_end_to_end() {
  let prefs = await openPreferencesViaOpenPreferencesAPI("paneSearch", {
    leaveOpen: true,
  });
  let doc = gBrowser.contentDocument;

  is(prefs.selectedPane, "paneSearch", "paneSearch routes to paneSearch");
  is(
    doc.location.hash,
    "#search",
    'hash is "#search", not "#paneSearch" — the pane prefix is stripped'
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

add_task(async function test_opener_waits_for_reused_pane_navigation() {
  await openPreferencesViaOpenPreferencesAPI("general", { leaveOpen: true });
  const tab = gBrowser.selectedTab;
  const prefsWindow = tab.linkedBrowser.contentWindow;
  const originalGotoPref = prefsWindow.gotoPref;
  const started = Promise.withResolvers();
  const ready = Promise.withResolvers();
  prefsWindow.gotoPref = async (...args) => {
    started.resolve();
    await ready.promise;
    return originalGotoPref.apply(prefsWindow, args);
  };

  let opening;
  try {
    let completed = false;
    opening = openPreferences("paneSearch").then(() => {
      completed = true;
    });
    await Promise.race([started.promise, opening]);
    await TestUtils.waitForTick();
    Assert.ok(!completed, "The opener waits for category navigation");
    ready.resolve();
    await opening;
    Assert.equal(
      prefsWindow.gLastCategory.category,
      "paneSearch",
      "The requested category is ready when the opener completes"
    );
  } finally {
    ready.resolve();
    try {
      await opening;
    } finally {
      prefsWindow.gotoPref = originalGotoPref;
      BrowserTestUtils.removeTab(tab);
    }
  }
});
