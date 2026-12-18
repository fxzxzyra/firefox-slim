/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

/*
 * Main tests for SearchSERPTelemetry - general engine visiting and link clicking.
 *
 * NOTE: As this test file is already fairly long-running, adding to this file
 * will likely cause timeout errors with test-verify jobs on Treeherder.
 * Therefore, please do not add further tasks to this file.
 */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  SearchUIUtils: "moz-src:///browser/components/search/SearchUIUtils.sys.mjs",
});

const TEST_PROVIDER_INFO = [
  {
    telemetryId: "example",
    searchPageRegexp:
      /^https:\/\/example.org\/browser\/browser\/components\/search\/test\/browser\/telemetry\/searchTelemetry(?:Ad)?/,
    queryParamNames: ["s"],
    codeParamName: "abc",
    taggedCodes: ["ff"],
    followOnParamNames: ["a"],
    extraAdServersRegexps: [/^https:\/\/example\.com\/ad2?/],
    components: [
      {
        type: SearchSERPTelemetryUtils.COMPONENTS.AD_LINK,
        default: true,
      },
    ],
  },
];

/**
 * Returns the index of the first search suggestion in the urlbar results.
 *
 * @returns {Promise<number>} An index, or -1 if there are no search suggestions.
 */
async function getFirstSuggestionIndex() {
  const matchCount = UrlbarTestUtils.getResultCount(window);
  for (let i = 0; i < matchCount; i++) {
    let result = await UrlbarTestUtils.getDetailsOfResultAt(window, i);
    if (
      result.type == UrlbarShared.RESULT_TYPE.SEARCH &&
      result.searchParams.suggestion
    ) {
      return i;
    }
  }
  return -1;
}

SearchTestUtils.init(this);

add_setup(async function () {
  SearchSERPTelemetry.overrideSearchTelemetryForTests(TEST_PROVIDER_INFO);
  await waitForIdle();
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.urlbar.suggest.searches", true],
      // Ensure to add search suggestion telemetry as search_suggestion not search_formhistory.
      ["browser.urlbar.maxHistoricalSearchSuggestions", 0],
      ["browser.search.widget.new", true],
    ],
  });
  // Enable local telemetry recording for the duration of the tests.
  let oldCanRecord = Services.telemetry.canRecordExtended;
  Services.telemetry.canRecordExtended = true;

  await SearchTestUtils.installSearchExtension(
    {
      search_url: getPageUrl(true),
      search_url_get_params: "s={searchTerms}&abc=ff",
      suggest_url:
        "https://example.org/browser/browser/components/search/test/browser/searchSuggestionEngine.sjs",
      suggest_url_get_params: "query={searchTerms}",
      name: "Example",
    },
    { setAsDefault: true }
  );

  await gCUITestUtils.addSearchBar();

  registerCleanupFunction(async () => {
    gCUITestUtils.removeSearchBar();
    SearchSERPTelemetry.overrideSearchTelemetryForTests();
    Services.telemetry.canRecordExtended = oldCanRecord;
    resetTelemetry();
  });
});

async function track_ad_click(
  expectedHistogramSource,
  expectedScalarSource,
  searchAdsFn,
  cleanupFn
) {
  searchCounts.clear();
  Services.telemetry.clearScalars();

  let expectedContentScalarKey = "example:tagged:ff";
  let expectedScalarKey = "example:tagged";
  let expectedHistogramSAPSourceKey = `other-Example.${expectedHistogramSource}`;
  let expectedContentScalar = `browser.search.content.${expectedScalarSource}`;
  let expectedWithAdsScalar = `browser.search.withads.${expectedScalarSource}`;
  let expectedAdClicksScalar = `browser.search.adclicks.${expectedScalarSource}`;

  let adImpressionPromise = waitForPageWithAdImpressions();
  let tab = await searchAdsFn();

  await assertSearchSourcesTelemetry(
    {
      [expectedHistogramSAPSourceKey]: 1,
    },
    {
      [expectedContentScalar]: { [expectedContentScalarKey]: 1 },
      [expectedWithAdsScalar]: { [expectedScalarKey]: 1 },
    }
  );

  await adImpressionPromise;

  let pageLoadPromise = BrowserTestUtils.waitForLocationChange(gBrowser);
  BrowserTestUtils.synthesizeMouseAtCenter("#ad1", {}, tab.linkedBrowser);
  await pageLoadPromise;
  await promiseWaitForAdLinkCheck();

  await assertSearchSourcesTelemetry(
    {
      [expectedHistogramSAPSourceKey]: 1,
    },
    {
      [expectedContentScalar]: { [expectedContentScalarKey]: 1 },
      [expectedWithAdsScalar]: { [expectedScalarKey]: 1 },
      [expectedAdClicksScalar]: { [expectedScalarKey]: 1 },
    }
  );

  assertSERPTelemetry([
    {
      impression: {
        source: expectedScalarSource,
      },
      engagements: [
        {
          action: SearchSERPTelemetryUtils.ACTIONS.CLICKED,
          target: SearchSERPTelemetryUtils.COMPONENTS.AD_LINK,
        },
      ],
      adImpressions: [
        {
          component: SearchSERPTelemetryUtils.COMPONENTS.AD_LINK,
          ads_loaded: "2",
          ads_visible: "2",
          ads_hidden: "0",
        },
      ],
    },
  ]);

  await cleanupFn();

  Services.fog.testResetFOG();
}

add_task(async function test_source_urlbar() {
  let tab;
  await track_ad_click(
    "urlbar",
    "urlbar",
    async () => {
      tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);

      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let idx = await getFirstSuggestionIndex();
      Assert.greaterOrEqual(idx, 0, "there should be a first suggestion");
      let loadPromise = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
      while (idx--) {
        EventUtils.sendKey("down");
      }
      EventUtils.sendKey("return");
      await loadPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_urlbar_newtab() {
  let tab;
  await track_ad_click(
    "urlbar",
    "urlbar",
    async () => {
      // Load a page because alt doesn't open new tabs on about:newtab.
      BrowserTestUtils.startLoadingURIString(
        gBrowser.selectedBrowser,
        "https://example.com"
      );
      await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);

      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let idx = await getFirstSuggestionIndex();
      Assert.greaterOrEqual(idx, 0, "there should be a first suggestion");
      while (idx--) {
        EventUtils.sendKey("down");
      }

      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeKey("VK_RETURN", { altKey: true });
      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_urlbar_oneoffs_newtab() {
  // Enable legacy one off buttons.
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.scotchBonnet.enableOverride", false]],
  });
  let tab;
  await track_ad_click(
    "urlbar",
    "urlbar",
    async () => {
      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });

      let oneOffs =
        UrlbarTestUtils.getOneOffSearchButtons(window).getSelectableButtons(
          true
        );

      let engines = await SearchService.getEngines();
      let index = engines.findIndex(e => e.name == "Example");
      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeMouseAtCenter(oneOffs[index], {
        accelKey: true,
        shiftKey: true,
      });
      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_source_searchbar() {
  let tab;
  await track_ad_click(
    "searchbar",
    "searchbar",
    async () => {
      tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
      await SearchbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });

      let loadPromise = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
      EventUtils.synthesizeKey("KEY_Enter");
      await loadPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_searchbar_newtab() {
  let tab;
  await track_ad_click(
    "searchbar",
    "searchbar",
    async () => {
      await SearchbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });

      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeKey("VK_RETURN", { altKey: true });
      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_system() {
  let tab;
  await track_ad_click(
    "system",
    "system",
    async () => {
      tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);

      let loadPromise = BrowserTestUtils.browserLoaded(tab.linkedBrowser);

      // This is not quite the same as calling from the commandline, but close
      // enough for this test.
      SearchUIUtils.loadSearch({
        window,
        searchText: "searchSuggestion",
        triggeringPrincipal:
          Services.scriptSecurityManager.getSystemPrincipal(),
        policyContainer: gBrowser.selectedBrowser.policyContainer,
        sapSource: "system",
      });

      await loadPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_searchModeSwitcher() {
  let tab;
  await track_ad_click(
    "urlbar-searchmode",
    "urlbar_searchmode",
    async () => {
      tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);
      let loadPromise = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
      popup
        .querySelector("panel-item[data-engine-name=Example]")
        .button.click();
      EventUtils.synthesizeKey("KEY_Enter");
      await loadPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_searchModeSwitcherNewtab() {
  let tab;
  await track_ad_click(
    "urlbar-searchmode",
    "urlbar_searchmode",
    async () => {
      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);

      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeMouseAtCenter(
        popup.querySelector("panel-item[data-engine-name=Example]"),
        { accelKey: true }
      );
      let popupHidden = UrlbarTestUtils.searchModeSwitcherPopupClosed(window);
      popup.hide();
      await popupHidden;

      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_searchModeSwitcherNewtabForeground() {
  let tab;
  await track_ad_click(
    "urlbar-searchmode",
    "urlbar_searchmode",
    async () => {
      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let popup = await UrlbarTestUtils.openSearchModeSwitcher(window);

      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeMouseAtCenter(
        popup.querySelector("panel-item[data-engine-name=Example]"),
        { accelKey: true, shiftKey: true }
      );
      let popupHidden = UrlbarTestUtils.searchModeSwitcherPopupClosed(window);
      popup.hide();
      await popupHidden;

      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});

add_task(async function test_source_searchModeSwitcherSearchbar() {
  let tab;
  await track_ad_click(
    "searchbar",
    "searchbar",
    async () => {
      await SearchbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: "searchSuggestion",
      });
      let popup = await SearchbarTestUtils.openSearchModeSwitcher(window);

      let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);
      EventUtils.synthesizeMouseAtCenter(
        popup.querySelector("panel-item[data-engine-name=Example]"),
        { accelKey: true }
      );
      let popupHidden =
        SearchbarTestUtils.searchModeSwitcherPopupClosed(window);
      popup.hide();
      await popupHidden;

      tab = await newTabPromise;
      return tab;
    },
    async () => {
      BrowserTestUtils.removeTab(tab);
    }
  );
});
