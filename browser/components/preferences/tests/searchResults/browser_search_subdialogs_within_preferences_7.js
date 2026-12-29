/*
 * This file contains tests for the Preferences search bar.
 */

requestLongerTimeout(2);

/**
 * Test for searching for the "Device Manager" subdialog.
 */
add_task(async function () {
  await openPreferencesViaOpenPreferencesAPI("paneGeneral", {
    leaveOpen: true,
  });
  await evaluateSearchResults("Security Modules and Devices", "certificates");
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});
