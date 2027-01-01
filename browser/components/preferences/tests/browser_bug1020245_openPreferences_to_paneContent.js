/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

// Test opening to the differerent panes and subcategories in Preferences

const kDefaultPane = "paneGeneral";
const kDefaultHash = "#general";
const kPermissionsDataPane = "panePermissionsData";
const kPermissionsDataHash = "#permissionsData";

add_task(async function () {
  let prefs = await openPreferencesViaOpenPreferencesAPI("panePrivacy");
  is(prefs.selectedPane, "panePrivacy", "Privacy pane was selected");
  prefs = await openPreferencesViaHash("privacy");
  is(
    prefs.selectedPane,
    "panePrivacy",
    "Privacy pane is selected when hash is 'privacy'"
  );
  prefs = await openPreferencesViaOpenPreferencesAPI("nonexistant-category");
  is(
    prefs.selectedPane,
    kDefaultPane,
    "Default pane is selected when a nonexistant-category is requested"
  );
  prefs = await openPreferencesViaHash("nonexistant-category");
  is(
    prefs.selectedPane,
    kDefaultPane,
    "Default pane is selected when hash is a nonexistant-category"
  );
  prefs = await openPreferencesViaHash();
  is(prefs.selectedPane, kDefaultPane, "Default pane is selected by default");
  prefs = await openPreferencesViaOpenPreferencesAPI(
    "permissionsData-reports",
    {
      leaveOpen: true,
    }
  );
  is(
    prefs.selectedPane,
    kPermissionsDataPane,
    "The reports section opens in Permissions and Data"
  );
  let doc = gBrowser.contentDocument;
  is(
    doc.location.hash,
    kPermissionsDataHash,
    "The subcategory should be removed from the URI"
  );
  await TestUtils.waitForCondition(
    () => doc.querySelector("[data-subcategory~='reports']"),
    "Wait for the reports section to render."
  );
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

// Test opening Preferences with subcategory on an existing Preferences tab. See bug 1358475.
add_task(async function () {
  let prefs = await openPreferencesViaOpenPreferencesAPI(kDefaultPane, {
    leaveOpen: true,
  });
  is(prefs.selectedPane, kDefaultPane, "Default pane is selected by default");
  let doc = gBrowser.contentDocument;
  is(
    doc.location.hash,
    kDefaultHash,
    "The subcategory should be removed from the URI"
  );
  // The reasons that here just call the `openPreferences` API without the helping function are
  //   - already opened one about:preferences tab up there and
  //   - the goal is to test on the existing tab and
  //   - using `openPreferencesViaOpenPreferencesAPI` would introduce more handling of additional about:blank and unneccessary event
  await openPreferences("permissionsData-reports");
  let selectedPane = gBrowser.contentWindow.gLastCategory?.category;
  is(
    selectedPane,
    kPermissionsDataPane,
    "The reused tab shows Permissions and Data"
  );
  is(
    doc.location.hash,
    kPermissionsDataHash,
    "The subcategory should be removed from the URI"
  );
  await TestUtils.waitForCondition(
    () => doc.querySelector("[data-subcategory~='reports']"),
    "Wait for the reports section to render."
  );
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

// Test opening to a subcategory displays the correct values for preferences
add_task(async function () {
  // Skip if crash reporting isn't enabled since the checkbox will be missing.
  if (!AppConstants.MOZ_CRASHREPORTER) {
    return;
  }

  await SpecialPowers.pushPrefEnv({
    set: [["browser.crashReports.unsubmittedCheck.autoSubmit2", true]],
  });
  await openPreferencesViaOpenPreferencesAPI("permissionsData-reports", {
    leaveOpen: true,
  });

  let doc = gBrowser.contentDocument;
  ok(
    doc.querySelector("#automaticallySubmitCrashesBox").checked,
    "Checkbox for automatically submitting crashes should be checked when the pref is true and only Reports are requested"
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
  await SpecialPowers.popPrefEnv();
});

add_task(async function () {
  // Skip if crash reporting isn't enabled since the checkbox will be missing.
  if (!AppConstants.MOZ_CRASHREPORTER) {
    return;
  }

  await SpecialPowers.pushPrefEnv({
    set: [["browser.crashReports.unsubmittedCheck.autoSubmit2", false]],
  });
  await openPreferencesViaOpenPreferencesAPI("permissionsData-reports", {
    leaveOpen: true,
  });

  let doc = gBrowser.contentDocument;
  ok(
    !doc.querySelector("#automaticallySubmitCrashesBox").checked,
    "Checkbox for automatically submitting crashes should not be checked when the pref is false only Reports are requested"
  );

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
  await SpecialPowers.popPrefEnv();
});

async function openPreferencesViaHash(aPane) {
  let tab = await openPrefsTab(aPane);
  let selectedPane = tab.linkedBrowser.contentWindow.gLastCategory?.category;
  BrowserTestUtils.removeTab(tab);
  return { selectedPane };
}
