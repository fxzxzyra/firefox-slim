/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// The Search CTA in private browsing: it renders in a private window, and a
// click runs the search through the *private* default engine, opening a
// *private* tab in the same window. A distinct private engine (and a
// non-private contrast task) prove the private search path is exercised rather
// than the normal default leaking through.

const CTA_PREF = "browser.netError.searchCTA.enabled";
// An empty path falls back to the registrable domain, so the query is
// deterministic without depending on keyword derivation.
const FAILED_URL = "https://foo.doesnotexist-searchctapbm.com/";
const EXPECTED_QUERY = "doesnotexist-searchctapbm.com";

add_setup(async function () {
  stubSearchCTASupportedEngine();
  pinSearchCTADecisionDeadline();
  // Enable a separate private default so getDefaultPrivate() returns the
  // dedicated engine below; the feature gate must be set before installing
  // it, or setDefaultPrivate() would fall back to the normal default.
  await SpecialPowers.pushPrefEnv({
    set: [
      [CTA_PREF, true],
      ["browser.search.separatePrivateDefault.featureGate", true],
      ["browser.search.separatePrivateDefault.enabled", true],
      // Treat the connectivity reading as always fresh so the bug 2055712 guard
      // is a no-op and this test doesn't depend on captive-portal state.
      ["browser.netError.searchCTA.connectivityFreshnessMs", 2147483647],
    ],
  });
  // Two engines sharing example.com (routed by the mochitest server) but tagged
  // with a distinct "variant" param so the click assertions can tell them apart.
  await SearchTestUtils.installSearchExtension(
    {
      name: "MozSearchCTAPbmNormal",
      search_url: "https://example.com/",
      search_url_get_params: "q={searchTerms}&variant=normal",
    },
    { setAsDefault: true }
  );
  await SearchTestUtils.installSearchExtension(
    {
      name: "MozSearchCTAPbmPrivate",
      search_url: "https://example.com/",
      search_url_get_params: "q={searchTerms}&variant=private",
    },
    { setAsDefaultPrivate: true }
  );
});

async function checkSearchWindow(win, isPrivate) {
  const { tab, browser } = await loadDnsNotFoundPage(FAILED_URL, win);
  let searchTab;
  try {
    await waitForSettledNetErrorCard(browser);
    await SpecialPowers.spawn(browser, [], () => {
      const card =
        content.document.querySelector("net-error-card").wrappedJSObject;
      for (const button of [card.reloadButton, card.searchCTAButton]) {
        ok(
          ContentTaskUtils.isVisible(button) && !button.disabled,
          "The recovery action is available"
        );
      }
    });

    const opened = BrowserTestUtils.waitForNewTab(win.gBrowser, null, true);
    await waitForSettledNetErrorCard(browser, {
      clickQuery: "searchCTAButton",
    });
    searchTab = await opened;
    is(
      win.gBrowser.selectedTab,
      searchTab,
      "Search opens in the foreground of the originating window"
    );
    is(
      PrivateBrowsingUtils.isBrowserPrivate(searchTab.linkedBrowser),
      isPrivate,
      "The search tab preserves the browsing mode"
    );
    const params = new URL(searchTab.linkedBrowser.currentURI.spec)
      .searchParams;
    is(
      params.get("variant"),
      isPrivate ? "private" : "normal",
      "Search uses the correct default engine"
    );
    is(params.get("q"), EXPECTED_QUERY, "The derived query is searched");
  } finally {
    if (searchTab) {
      BrowserTestUtils.removeTab(searchTab);
    }
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_privateSearch() {
  const win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  try {
    await checkSearchWindow(win, true);
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function test_normalSearch() {
  await checkSearchWindow(window, false);
});
