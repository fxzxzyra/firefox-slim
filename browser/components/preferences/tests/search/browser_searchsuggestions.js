const SUGGEST_PREF_NAME = "browser.search.suggest.enabled";
const URLBAR_SUGGEST_PREF_NAME = "browser.urlbar.suggest.searches";
const PRIVATE_PREF_NAME = "browser.search.suggest.enabled.private";

add_task(async function test_search_suggestions() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [SUGGEST_PREF_NAME, true],
      [URLBAR_SUGGEST_PREF_NAME, false],
      [PRIVATE_PREF_NAME, false],
    ],
  });
  await openPreferencesViaOpenPreferencesAPI("search", { leaveOpen: true });
  try {
    let doc = gBrowser.selectedBrowser.contentDocument;
    let suggestions = doc.getElementById("suggestionsInSearchFieldsCheckbox");
    let privateBox = doc.getElementById(
      "showSearchSuggestionsPrivateWindowsCheckbox"
    );

    ok(!suggestions.checked, "Address bar suggestions are initially off");
    suggestions.click();
    await suggestions.updateComplete;
    ok(suggestions.checked, "Search suggestions are enabled");
    ok(
      Services.prefs.getBoolPref(URLBAR_SUGGEST_PREF_NAME),
      "Address bar suggestions are enabled"
    );
    ok(!privateBox.checked, "Private suggestions remain off");

    privateBox.click();
    await privateBox.updateComplete;
    ok(
      Services.prefs.getBoolPref(PRIVATE_PREF_NAME),
      "Private suggestions can be enabled independently"
    );

    suggestions.click();
    await privateBox.updateComplete;
    ok(
      !Services.prefs.getBoolPref(SUGGEST_PREF_NAME),
      "Search suggestions are off"
    );
    ok(
      !Services.prefs.getBoolPref(URLBAR_SUGGEST_PREF_NAME),
      "Address bar suggestions are off"
    );
    ok(privateBox.disabled, "Private suggestions are unavailable");
    ok(
      Services.prefs.getBoolPref(PRIVATE_PREF_NAME),
      "The private choice is preserved"
    );

    suggestions.click();
    await privateBox.updateComplete;
    ok(
      !privateBox.disabled && privateBox.checked,
      "Private suggestions are restored"
    );
  } finally {
    gBrowser.removeCurrentTab();
    await SpecialPowers.popPrefEnv();
  }
});
