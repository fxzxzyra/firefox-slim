add_task(async function test_openPreferences_spotlight() {
  for (let [arg, expectedPane, expectedHash, expectedSubcategory] of [
    [
      "permissionsData-reports",
      "panePermissionsData",
      "#permissionsData",
      "reports",
    ],
    [
      "permissionsData-permissions-block-popups",
      "panePermissionsData",
      "#permissionsData",
      "permissions-block-popups",
    ],
    ["tabsBrowsing-layout", "paneTabsBrowsing", "#tabsBrowsing", "layout"],
    ["privacy-sitedata", "panePrivacy", "#privacy", "sitedata"],
    ["privacy-etpStatus", "panePrivacy", "#privacy", "etpStatus"],
  ]) {
    let prefs = await openPreferencesViaOpenPreferencesAPI(arg, {
      leaveOpen: true,
    });
    is(prefs.selectedPane, expectedPane, "The right pane is selected");
    let doc = gBrowser.contentDocument;
    is(
      doc.location.hash,
      expectedHash,
      "The subcategory should be removed from the URI"
    );
    let selector = `[data-category="${expectedPane}"] .spotlight[data-subcategory~="${expectedSubcategory}"]`;
    await TestUtils.waitForCondition(
      () =>
        [...doc.querySelectorAll(selector)].some(el => el.checkVisibility()),
      `Wait for ${expectedSubcategory} to be highlighted in ${expectedPane}`
    );

    doc.defaultView.spotlight(null);
    is(
      doc.querySelector(".spotlight"),
      null,
      "The spotlighted section is cleared"
    );

    BrowserTestUtils.removeTab(gBrowser.selectedTab);
  }
});
