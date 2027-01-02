/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests the sap.search_form_counts event on the urlbar.
 */

const CONFIG = [
  {
    identifier: "defaultEngine",
  },
  {
    identifier: "second_engine",
    base: {
      name: "Second Engine",
      urls: {
        search_form: {
          base: "https://www.example.com/searchform",
        },
      },
    },
  },
];
const TEST_ENGINE_BASENAME = "testEngine.xml";
const TEST_ENGINE_NAME = "Foo";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.scotchBonnet.enableOverride", true]],
  });
  await SearchTestUtils.updateRemoteSettingsConfig(CONFIG);
  await SearchTestUtils.installOpenSearchEngine({
    url: getRootDirectory(gTestPath) + "../" + TEST_ENGINE_BASENAME,
  });
  registerCleanupFunction(resetTelemetry);
});

add_task(async function test_appProvided() {
  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);
  info("Choose Second Engine in the unified search button popup.");
  let item = popup.querySelector(
    'panel-item[data-engine-name="Second Engine"]'
  );
  let popupHidden = UrlbarTestUtils.searchModeSwitcherPopupClosed(window);
  let loaded = BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
  EventUtils.synthesizeMouseAtCenter(item, { shiftKey: true });
  await Promise.all([popupHidden, loaded]);

  let events = Glean.sap.searchFormCounts.testGetValue();
  Assert.equal(events.length, 1, "Event was recorded");
  Assert.equal(events[0].extra.source, "urlbar", "Source is correct");
  Assert.equal(events[0].extra.provider_id, "second_engine", "Id is correct");

  resetTelemetry();
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_extension() {
  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);
  info("Choose extension engine in the unified search button popup.");
  let item = popup.querySelector(
    `panel-item[data-engine-name="${TEST_ENGINE_NAME}"]`
  );
  let popupHidden = UrlbarTestUtils.searchModeSwitcherPopupClosed(window);
  let loaded = BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
  EventUtils.synthesizeMouseAtCenter(item, { shiftKey: true });
  await Promise.all([popupHidden, loaded]);

  let events = Glean.sap.searchFormCounts.testGetValue();
  Assert.equal(events.length, 1, "Event was recorded");
  Assert.equal(events[0].extra.source, "urlbar", "Source is correct");
  Assert.equal(events[0].extra.provider_id, "other");

  resetTelemetry();
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_actualSearch() {
  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: "foo",
  });
  let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);
  info("Shift-click Second Engine in the unified search button popup.");
  let item = popup.querySelector(
    'panel-item[data-engine-name="Second Engine"]'
  );
  let popupHidden = UrlbarTestUtils.searchModeSwitcherPopupClosed(window);
  let loaded = BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
  EventUtils.synthesizeMouseAtCenter(item, { shiftKey: true });
  await Promise.all([popupHidden, loaded]);

  let events = Glean.sap.searchFormCounts.testGetValue();
  // Since we used the unified search button to search (not to open the search
  // form), no event should be recorded in `sap.searchFormCounts`.
  Assert.equal(events, null, "No search form event was recorded");

  resetTelemetry();
  BrowserTestUtils.removeTab(tab);
});
