/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

ChromeUtils.defineESModuleGetters(globalThis, {
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
});
const { ProfileAge } = ChromeUtils.importESModule(
  "resource://gre/modules/ProfileAge.sys.mjs"
);

const HAS_IMPORTED_HISTORY_PREF = "browser.migrate.interactions.history";
const IMPORT_HISTORY_DISMISSED_PREF =
  "browser.tabs.firefox-view.importHistory.dismissed";
const NEVER_REMEMBER_HISTORY_PREF = "browser.privatebrowsing.autostart";

const EMPTY_HEADER_L10N_ID = "firefoxview-history-empty-header-2";
const EMPTY_DESCRIPTION_L10N_ID = "firefoxview-history-empty-description-2";
const NEVER_REMEMBER_HEADER_L10N_ID =
  "firefoxview-dont-remember-history-empty-header-3";
const NEVER_REMEMBER_DESCRIPTION_L10N_ID =
  "firefoxview-dont-remember-history-empty-description-2";

const DAY_MS = 24 * 60 * 60 * 1000;
const today = new Date();
const yesterday = new Date(Date.now() - DAY_MS);
const twoDaysAgo = new Date(Date.now() - DAY_MS * 2);
const threeDaysAgo = new Date(Date.now() - DAY_MS * 3);
const fourDaysAgo = new Date(Date.now() - DAY_MS * 4);
const oneMonthAgo = new Date(today);
const dates = [
  today,
  yesterday,
  twoDaysAgo,
  threeDaysAgo,
  fourDaysAgo,
  oneMonthAgo,
];

// Set the date for the first day of the last month
oneMonthAgo.setDate(1);
if (oneMonthAgo.getMonth() === 0) {
  // If today's date is in January, use first day in December from the previous year
  oneMonthAgo.setMonth(11);
  oneMonthAgo.setFullYear(oneMonthAgo.getFullYear() - 1);
} else {
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
}

function isElInViewport(element) {
  const boundingRect = element.getBoundingClientRect();
  return (
    boundingRect.top >= 0 &&
    boundingRect.left >= 0 &&
    boundingRect.bottom <=
      (window.innerHeight || document.documentElement.clientHeight) &&
    boundingRect.right <=
      (window.innerWidth || document.documentElement.clientWidth)
  );
}

async function historyComponentReady(historyComponent, expectedHistoryItems) {
  await TestUtils.waitForCondition(
    () => historyComponent.controller.totalVisitsCount === expectedHistoryItems,
    "History component ready"
  );

  let expected = historyComponent.controller.historyVisits.length;
  let actual = historyComponent.cards.length;

  is(expected, actual, `Total number of cards should be ${expected}`);
}

async function addHistoryItems(dateAdded) {
  await PlacesUtils.history.insert({
    url: URLs[0],
    title: "Example Domain 1",
    visits: [{ date: dateAdded }],
  });
  await PlacesUtils.history.insert({
    url: URLs[1],
    title: "Example Domain 2",
    visits: [{ date: dateAdded }],
  });
  await PlacesUtils.history.insert({
    url: URLs[2],
    title: "Example Domain 3",
    visits: [{ date: dateAdded }],
  });
  await PlacesUtils.history.insert({
    url: URLs[3],
    title: "Example Domain 4",
    visits: [{ date: dateAdded }],
  });
}

function createHistoryEntries() {
  let historyEntries = [];
  for (let i = 0; i < 4; i++) {
    historyEntries.push({
      url: URLs[i],
      title: `Example Domain ${i}`,
      visits: dates.map(date => [{ date }]),
    });
  }
  return historyEntries;
}

async function withDefaultHistoryView(options, callback) {
  const saved = new Map(
    ["columns", "sort"].map(attribute => [
      attribute,
      Services.xulStore.getValue("about:firefoxview", "history", attribute),
    ])
  );
  for (const attribute of saved.keys()) {
    Services.xulStore.removeValue("about:firefoxview", "history", attribute);
  }
  try {
    return await withFirefoxView(options, callback);
  } finally {
    for (const [attribute, value] of saved) {
      if (value) {
        Services.xulStore.setValue(
          "about:firefoxview",
          "history",
          attribute,
          value
        );
      } else {
        Services.xulStore.removeValue(
          "about:firefoxview",
          "history",
          attribute
        );
      }
    }
    Services.obs.notifyObservers(
      null,
      "firefoxview-management-columns-changed",
      "history"
    );
  }
}

add_setup(async () => {
  registerCleanupFunction(async () => {
    await SpecialPowers.popPrefEnv();
    await PlacesUtils.history.clear();
  });
});

add_task(async function test_list_ordering() {
  await PlacesUtils.history.clear();
  const historyEntries = createHistoryEntries();
  await PlacesUtils.history.insertMany(historyEntries);
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;

    await navigateToViewAndWait(document, "history");

    let historyComponent = await TestUtils.waitForCondition(
      () => document.querySelector("view-history"),
      "History component rendered"
    );
    historyComponent.controller.profileAge = 8;

    await historyComponentReady(historyComponent, historyEntries.length);

    let firstCard = historyComponent.cards[0];

    info("The first card should have a header for 'Today'.");
    await BrowserTestUtils.waitForMutationCondition(
      firstCard.querySelector("[slot=header]"),
      { attributes: true },
      () =>
        document.l10n.getAttributes(firstCard.querySelector("[slot=header]"))
          .id === "firefoxview-history-date-today"
    );

    // Select first history item in first card
    Services.fog.testResetFOG();
    await TestUtils.waitForCondition(
      () => historyComponent.lists[0].rowEls.length,
      "The first history list to have row elements"
    );
    let firstHistoryLink = historyComponent.lists[0].rowEls[0].mainEl;
    let promiseHidden = BrowserTestUtils.waitForEvent(
      document,
      "visibilitychange"
    );
    EventUtils.synthesizeMouseAtCenter(firstHistoryLink, {}, content);
    Assert.equal(
      1,
      Glean.firefoxviewNext.historyVisits.testGetValue().length,
      "Expected one history event."
    );
    await promiseHidden;
    await openFirefoxViewTab(browser.documentGlobal);

    // Test number of cards when sorted by site/domain
    Services.fog.testResetFOG();
    // Select sort by site option
    EventUtils.synthesizeMouseAtCenter(
      historyComponent.sortInputs[1],
      {},
      content
    );
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    let sortEvents = Glean.firefoxviewNext.sortHistoryTabs.testGetValue();
    Assert.equal(1, sortEvents.length, "Expected one sort event.");
    Assert.deepEqual(
      { sort_type: "site", search_start: "false" },
      sortEvents[0].extra
    );

    let expectedNumOfCards = historyComponent.controller.historyVisits.length;

    info(`Total number of cards should be ${expectedNumOfCards}`);
    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () => expectedNumOfCards === historyComponent.cards.length
    );

    Services.fog.testResetFOG();
    // Select sort by date option
    EventUtils.synthesizeMouseAtCenter(
      historyComponent.sortInputs[0],
      {},
      content
    );
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    sortEvents = Glean.firefoxviewNext.sortHistoryTabs.testGetValue();
    Assert.equal(1, sortEvents.length, "Expected one sort event.");
    Assert.deepEqual(
      { sort_type: "date", search_start: "false" },
      sortEvents[0].extra
    );

    // clean up extra tabs
    while (gBrowser.tabs.length > 1) {
      BrowserTestUtils.removeTab(gBrowser.tabs.at(-1));
    }
  });
});

add_task(async function test_empty_states() {
  await PlacesUtils.history.clear();
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;

    await navigateToViewAndWait(document, "history");

    let historyComponent = document.querySelector("view-history");
    historyComponent.controller.profileAge = 8;
    await TestUtils.waitForCondition(
      () => historyComponent.emptyState,
      "Waiting for the history component to be in the empty state"
    );
    let emptyStateCard = historyComponent.emptyState;
    Assert.equal(
      document.l10n.getAttributes(emptyStateCard.headerEl.querySelector("span"))
        .id,
      EMPTY_HEADER_L10N_ID,
      "Initial empty state header has the expected text."
    );
    Assert.equal(
      document.l10n.getAttributes(emptyStateCard.descriptionEls[0]).id,
      EMPTY_DESCRIPTION_L10N_ID,
      "Initial empty state description has the expected text."
    );

    // Test empty state when History mode is set to never remember
    Services.prefs.setBoolPref(NEVER_REMEMBER_HISTORY_PREF, true);
    // Manually update the history component from the test, since changing this setting
    // in about:preferences will require a browser reload
    historyComponent.requestUpdate();
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    emptyStateCard = historyComponent.emptyState;
    Assert.equal(
      document.l10n.getAttributes(emptyStateCard.headerEl.querySelector("span"))
        .id,
      NEVER_REMEMBER_HEADER_L10N_ID,
      "Empty state with never remember history header has the expected text."
    );
    Assert.equal(
      document.l10n.getAttributes(emptyStateCard.descriptionEls[0]).id,
      NEVER_REMEMBER_DESCRIPTION_L10N_ID,
      "Empty state with never remember history description has the expected text."
    );
    // Reset History mode to Remember
    Services.prefs.setBoolPref(NEVER_REMEMBER_HISTORY_PREF, false);
    // Manually update the history component from the test, since changing this setting
    // in about:preferences will require a browser reload
    historyComponent.requestUpdate();
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );

    // Test import history banner shows if profile age is 7 days or less and
    // user hasn't already imported history from another browser
    Services.prefs.setBoolPref(IMPORT_HISTORY_DISMISSED_PREF, false);
    Services.prefs.setBoolPref(HAS_IMPORTED_HISTORY_PREF, true);
    ok(!historyComponent.cards.length, "Import history banner not shown yet");
    historyComponent.controller.profileAge = 0;
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    ok(
      !historyComponent.cards.length,
      "Import history banner still not shown yet"
    );
    Services.prefs.setBoolPref(HAS_IMPORTED_HISTORY_PREF, false);
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    const importHistoryBanner =
      historyComponent.cards[0].mainSlot.assignedNodes()[0];
    Assert.equal(
      document.l10n.getAttributes(importHistoryBanner.querySelector("#header"))
        .id,
      "firefoxview-import-history-header",
      "Import history banner is shown"
    );
    let importHistoryCloseButton =
      historyComponent.cards[0].querySelector("moz-button.close");
    importHistoryCloseButton.click();
    await TestUtils.waitForCondition(
      () => historyComponent.fullyUpdated,
      "Waiting for the history component to be fully updated"
    );
    ok(
      Services.prefs.getBoolPref(IMPORT_HISTORY_DISMISSED_PREF, true) &&
        !historyComponent.cards.length,
      "Import history banner has been dismissed."
    );
    // Reset profileAge to greater than 7 to avoid affecting other tests
    historyComponent.controller.profileAge = 8;
    Services.prefs.setBoolPref(IMPORT_HISTORY_DISMISSED_PREF, false);

    gBrowser.removeTab(gBrowser.selectedTab);
  });
});

add_task(async function test_observers_removed_when_view_is_hidden() {
  await PlacesUtils.history.clear();
  const NEW_TAB_URL = "https://example.com";
  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    NEW_TAB_URL
  );
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const historyComponent = document.querySelector("view-history");
    historyComponent.controller.profileAge = 8;
    let visitList = await TestUtils.waitForCondition(
      () => historyComponent.cards?.[0]?.querySelector("view-tree-list"),
      "the first history card to have a tab list"
    );
    info("The list should show a visit from the new tab.");
    await TestUtils.waitForCondition(
      () => visitList.rowEls.length === 1,
      "visit list to have exactly one row element"
    );

    let promiseHidden = BrowserTestUtils.waitForEvent(
      document,
      "visibilitychange"
    );
    await BrowserTestUtils.switchTab(gBrowser, tab);
    await promiseHidden;
    const { date } = await PlacesUtils.history
      .fetch(NEW_TAB_URL, {
        includeVisits: true,
      })
      .then(({ visits }) => visits[0]);
    await addHistoryItems(date);
    is(
      visitList.rowEls.length,
      1,
      "The list does not update when Firefox View is hidden."
    );

    info("The list should update when Firefox View is visible.");
    await openFirefoxViewTab(browser.documentGlobal);
    visitList = await TestUtils.waitForCondition(
      () => historyComponent.cards?.[0]?.querySelector("view-tree-list"),
      "the first history card to have a tab list"
    );
    await TestUtils.waitForCondition(
      () => visitList.rowEls.length > 1,
      "visit list to have more than one row element"
    );

    BrowserTestUtils.removeTab(tab);
  });
});

add_task(async function test_search_history() {
  await PlacesUtils.history.clear();
  const historyEntries = createHistoryEntries();
  await PlacesUtils.history.insertMany(historyEntries);
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const historyComponent = document.querySelector("view-history");
    historyComponent.controller.profileAge = 8;
    await historyComponentReady(historyComponent, historyEntries.length);
    const searchTextbox = await TestUtils.waitForCondition(
      () => historyComponent.searchTextbox,
      "The search textbox is displayed."
    );

    info("Input a search query.");
    // Clear any popovers that might obscure content.
    EventUtils.synthesizeKey("VK_ESCAPE", {}, window);
    EventUtils.synthesizeMouseAtCenter(searchTextbox, {}, content);
    EventUtils.sendString("Example Domain 1", content);
    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () =>
        historyComponent.cards.length === 1 &&
        document.l10n.getAttributes(
          historyComponent.cards[0].querySelector("[slot=header]")
        ).id === "firefoxview-search-results-header"
    );
    await TestUtils.waitForCondition(() => {
      const { rowEls } = historyComponent.lists[0];
      return rowEls.length === 1 && rowEls[0].mainEl.href === URLs[1];
    }, "There is one matching search result.");

    info("Input a bogus search query.");
    EventUtils.synthesizeMouseAtCenter(searchTextbox, {}, content);
    EventUtils.sendString("Bogus Query", content);
    await TestUtils.waitForCondition(() => {
      const tabList = historyComponent.lists[0];
      return tabList?.emptyState;
    }, "There are no matching search results.");

    info("Clear the search query.");
    searchTextbox.select();
    EventUtils.synthesizeKey("VK_BACK_SPACE");
    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () =>
        historyComponent.cards.length ===
        historyComponent.controller.historyVisits.length
    );
    searchTextbox.blur();

    info("Input a bogus search query with keyboard.");
    EventUtils.synthesizeKey("f", { accelKey: true }, content);
    EventUtils.sendString("Bogus Query", content);
    await TestUtils.waitForCondition(() => {
      const tabList = historyComponent.lists[0];
      return tabList?.emptyState;
    }, "There are no matching search results.");

    info("Clear the search query with keyboard.");
    is(
      historyComponent.shadowRoot.activeElement,
      searchTextbox,
      "Search input is focused"
    );
    let clearButton = SpecialPowers.getInputButton(searchTextbox.inputEl);
    EventUtils.synthesizeMouseAtCenter(clearButton, {}, content);
    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () =>
        historyComponent.cards.length ===
        historyComponent.controller.historyVisits.length
    );
  });
});

add_task(async function test_search_ignores_stale_queries() {
  await PlacesUtils.history.clear();
  const historyEntries = createHistoryEntries();
  await PlacesUtils.history.insertMany(historyEntries);

  let bogusQueryInProgress = false;
  const searchDeferred = Promise.withResolvers();
  const realDatabase = await PlacesUtils.promiseLargeCacheDBConnection();
  const mockDatabase = {
    executeCached: async (sql, options) => {
      if (options.query === "Bogus Query") {
        bogusQueryInProgress = true;
        await searchDeferred.promise;
      }
      return realDatabase.executeCached(sql, options);
    },
    interrupt: () => searchDeferred.reject(),
  };
  const stub = sinon
    .stub(PlacesUtils, "promiseLargeCacheDBConnection")
    .resolves(mockDatabase);

  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const historyComponent = document.querySelector("view-history");
    historyComponent.controller.profileAge = 8;
    await historyComponentReady(historyComponent, historyEntries.length);
    const searchTextbox = await TestUtils.waitForCondition(
      () => historyComponent.searchTextbox,
      "The search textbox is displayed."
    );

    info("Input a bogus search query.");
    EventUtils.synthesizeMouseAtCenter(searchTextbox, {}, content);
    EventUtils.sendString("Bogus Query", content);
    await TestUtils.waitForCondition(
      () => bogusQueryInProgress,
      "The bogus query to be in progress"
    );

    info("Clear the bogus query.");
    let clearButton = SpecialPowers.getInputButton(searchTextbox.inputEl);
    EventUtils.synthesizeMouseAtCenter(clearButton, {}, content);
    await searchTextbox.updateComplete;

    info("Input a real search query.");
    EventUtils.synthesizeMouseAtCenter(searchTextbox, {}, content);
    EventUtils.sendString("Example Domain 1", content);
    await TestUtils.waitForCondition(() => {
      const { rowEls } = historyComponent.lists[0];
      return rowEls.length === 1 && rowEls[0].mainEl.href === URLs[1];
    }, "There is one matching search result.");
    searchDeferred.resolve();
    await TestUtils.waitForTick();
    const tabList = historyComponent.lists[0];
    ok(!tabList.emptyState, "Empty state should not be shown.");
  });

  stub.restore();
});

add_task(async function test_persist_collapse_card_after_view_change() {
  await PlacesUtils.history.clear();
  await addHistoryItems(today);
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const historyComponent = document.querySelector("view-history");
    historyComponent.controller.profileAge = 8;
    await TestUtils.waitForCondition(
      () => historyComponent.controller.totalVisitsCount === 4,
      "The history component to have a total visit count of 4"
    );
    let firstHistoryCard = historyComponent.cards[0];
    ok(
      firstHistoryCard.isExpanded,
      "The first history card is expanded initially."
    );

    // Collapse history card
    EventUtils.synthesizeMouseAtCenter(firstHistoryCard.summaryEl, {}, content);
    is(
      firstHistoryCard.detailsEl.hasAttribute("open"),
      false,
      "The first history card is now collapsed."
    );

    // Switch to a new view and then back to History
    await navigateToViewAndWait(document, "opentabs");
    await navigateToViewAndWait(document, "history");

    // Check that first history card is still collapsed after changing view
    ok(
      !firstHistoryCard.isExpanded,
      "The first history card is still collapsed after changing view."
    );

    await PlacesUtils.history.clear();
    gBrowser.removeTab(gBrowser.selectedTab);
  });
});

add_task(async function test_forget_about_this_site_option() {
  await PlacesUtils.history.clear();
  const TEST_URL = "https://example.com/";
  await PlacesUtils.history.insert({
    url: TEST_URL,
    title: "Example Domain",
    visits: [{ date: new Date() }],
  });
  await withDefaultHistoryView({}, async browser => {
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const historyComponent = document.querySelector("view-history");

    await TestUtils.waitForCondition(() => historyComponent.fullyUpdated);

    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () => historyComponent.lists[0]
    );
    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.lists[0].shadowRoot,
      { subtree: true, childList: true },
      () => historyComponent.lists[0].rowEls.length === 1
    );

    const firstTabList = historyComponent.lists[0];
    const firstItem = firstTabList.rowEls[0];
    const panelList = historyComponent.panelList;
    EventUtils.synthesizeMouseAtCenter(
      firstItem.secondaryButtonEl,
      {},
      content
    );
    await BrowserTestUtils.waitForEvent(panelList, "shown");
    const panelItems = Array.from(panelList.children).filter(
      panelItem => panelItem.nodeName === "PANEL-ITEM"
    );

    const forgetOption = panelItems.find(
      item => item.dataset.l10nId === "firefoxview-history-context-forget-site"
    );

    ok(
      forgetOption,
      "Forget About This Site option is present in the context menu."
    );
    let dialogOpened = BrowserTestUtils.promiseAlertDialogOpen(
      null,
      "chrome://browser/content/places/clearDataForSite.xhtml",
      { isSubDialog: true }
    );
    const promiseForgotten =
      PlacesTestUtils.waitForNotification("page-removed");
    EventUtils.synthesizeMouseAtCenter(forgetOption, {}, content);
    info("Forget About This Site option clicked.");

    let dialog = await dialogOpened;
    info("Dialog opened.");

    let removeButton = dialog.document
      .querySelector("dialog")
      .getButton("accept");

    removeButton.click();
    info("Clear Data button clicked.");
    await Promise.all([
      BrowserTestUtils.waitForEvent(dialog, "unload"),
      promiseForgotten,
    ]);
    info("Site forgotten successfully.");

    await BrowserTestUtils.waitForMutationCondition(
      historyComponent.shadowRoot,
      { childList: true, subtree: true },
      () => !historyComponent.lists[0]?.rowEls.length
    );
    ok(
      !historyComponent.lists[0]?.rowEls.length,
      "The site has been removed from the history list."
    );
    gBrowser.removeTab(gBrowser.selectedTab);
  });
});

add_task(async function test_complete_history_collection() {
  await PlacesUtils.history.clear();
  const now = new Date();
  // Exercise multiple days in one older month and more than a sidebar-sized
  // result set, using the real Places database and history view.
  const entries = Array.from({ length: 305 }, (_, index) => ({
    url: `https://example.com/complete-history/${index}`,
    title: `Complete history ${index}`,
    visits: [
      {
        date: new Date(
          now.getFullYear(),
          now.getMonth() - 3,
          12 + (index % 2),
          12
        ),
      },
    ],
  }));
  const expectedURLs = entries.map(entry => entry.url).sort();
  await PlacesUtils.history.insertMany(entries);

  try {
    await withDefaultHistoryView({}, async browser => {
      const { document } = browser.contentWindow;
      await navigateToViewAndWait(document, "history");
      const history = document.querySelector("view-history");
      history.controller.profileAge = 8;
      await TestUtils.waitForCondition(
        () => history.controller.totalVisitsCount === entries.length,
        "The complete stored history has loaded"
      );
      await history.updateComplete;

      Assert.equal(
        history.cards.length,
        1,
        "Older days share one monthly card"
      );
      Assert.deepEqual(
        history.controller.historyVisits
          .flatMap(card => card.items.map(visit => visit.url))
          .sort(),
        expectedURLs,
        "Date sorting includes every stored page from the older month"
      );

      EventUtils.synthesizeMouseAtCenter(history.sortInputs[1], {}, content);
      await TestUtils.waitForCondition(
        () =>
          history.controller.historyCache.sortOption === "site" &&
          history.controller.totalVisitsCount === entries.length,
        "Site sorting has finished loading the complete collection"
      );
      Assert.deepEqual(
        history.controller.historyVisits
          .flatMap(card => card.items.map(visit => visit.url))
          .sort(),
        expectedURLs,
        "Site sorting preserves every stored page"
      );

      await history.updateComplete;
      const nodes = history.getNodesInOrder();
      const first = nodes[0];
      const last = nodes.at(-1);
      first.list.scrollIntoView({ block: "start" });
      await TestUtils.waitForCondition(
        () => first.domNode,
        "The first history row rendered"
      );
      first.domNode.focus();
      EventUtils.synthesizeKey("KEY_End", {}, browser.contentWindow);
      await TestUtils.waitForCondition(
        () => last.domNode?.matches(":focus"),
        "End renders and focuses the last row of the full history collection"
      );
      const search = history.searchTextbox;
      EventUtils.synthesizeMouseAtCenter(search, {}, content);
      EventUtils.sendString("complete-history", content);
      await TestUtils.waitForCondition(
        () => history.controller.searchResults?.length === entries.length,
        "All matching pages are available in search results"
      );
      Assert.deepEqual(
        history.controller.searchResults.map(visit => visit.url).sort(),
        expectedURLs,
        "History search includes matches beyond the former sidebar limit"
      );
    });
  } finally {
    await PlacesUtils.history.clear();
  }
});

const HISTORY_BULK_URLS = [
  "https://example.com/history-bulk-a",
  "https://example.com/history-bulk-b",
  "https://example.com/history-bulk-c",
  "https://example.com/history-bulk-keep",
];

async function withHistoryBulkFixture(callback) {
  await PlacesUtils.history.clear();
  const now = new Date();
  const older = new Date(now.getTime() - DAY_MS);
  await PlacesUtils.history.insertMany(
    HISTORY_BULK_URLS.map((url, index) => ({
      url,
      title: `History <page> ${index}`,
      visits:
        index === 0
          ? [{ date: now }, { date: older }]
          : [{ date: index === 2 ? older : now }],
    }))
  );
  try {
    await withDefaultHistoryView({}, async browser => {
      const history =
        await browser.documentGlobal.FirefoxViewHandler.getView("history");
      history.controller.profileAge = 8;
      await TestUtils.waitForCondition(
        () => history.controller.totalVisitsCount === 5,
        "All fixture visits are available across date groups"
      );
      await history.updateComplete;
      await TestUtils.waitForCondition(
        () => history.getNodesInOrder().length === 5,
        "History lists received the fixture rows"
      );
      await callback(history, browser);
    });
  } finally {
    await PlacesUtils.history.clear();
  }
}

async function clickHistoryNode(history, node, modifiers = {}) {
  node.list.scrollIntoView({ block: "center" });
  await TestUtils.waitForCondition(
    () => node.domNode,
    "The history row rendered"
  );
  EventUtils.synthesizeMouseAtCenter(
    node.domNode.mainEl,
    modifiers,
    history.documentGlobal
  );
  await TestUtils.waitForCondition(
    () => node.domNode?.getAttribute("aria-selected") === "true",
    "The history row is selected"
  );
}

add_task(async function test_history_bulk_copy_and_delete() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: HISTORY_BULK_URLS[0],
    title: "Preserved bookmark",
  });
  try {
    await withHistoryBulkFixture(async (history, browser) => {
      const nodes = history.getNodesInOrder();
      const repeated = nodes.filter(
        node => node.item.url === HISTORY_BULK_URLS[0]
      );
      const second = nodes.find(node => node.item.url === HISTORY_BULK_URLS[1]);
      await clickHistoryNode(history, repeated[0], { ctrlKey: true });
      await clickHistoryNode(history, second, { ctrlKey: true });
      await clickHistoryNode(history, repeated[1], { ctrlKey: true });
      Assert.equal(
        history.treeView.getSelectedTabItems().length,
        3,
        "Selection spans multiple date groups"
      );
      Assert.deepEqual(
        history.selectedHistory.map(page => page.url).sort(),
        HISTORY_BULK_URLS.slice(0, 2),
        "Repeated visits are handled as two distinct pages"
      );
      for (const list of history.lists) {
        Assert.equal(
          list.shadowRoot
            .getElementById("fxview-tab-list")
            .getAttribute("aria-multiselectable"),
          "true",
          "The collection exposes multiple selection"
        );
      }
      const copy = () =>
        EventUtils.synthesizeKey(
          "c",
          { accelKey: true },
          browser.contentWindow
        );
      await SimpleTest.promiseClipboardChange(
        text =>
          text.split(/\r?\n/).sort().join("\n") ===
          HISTORY_BULK_URLS.slice(0, 2).join("\n"),
        copy
      );
      const { PlacesUIUtils } = ChromeUtils.importESModule(
        "moz-src:///browser/components/places/PlacesUIUtils.sys.mjs"
      );
      const clipboard = PlacesUIUtils.readBookmarkClipboard();
      Assert.deepEqual(
        clipboard.validNodes
          .map(node => ({ uri: node.uri, title: node.title }))
          .sort((a, b) => a.uri.localeCompare(b.uri)),
        HISTORY_BULK_URLS.slice(0, 2).map((uri, index) => ({
          uri,
          title: `History <page> ${index}`,
        })),
        "Copied history can be pasted as bookmarks with its titles"
      );
      EventUtils.synthesizeKey("KEY_Delete", {}, browser.contentWindow);
      await TestUtils.waitForCondition(
        () => history.controller.totalVisitsCount === 2,
        "Bulk deletion removes every visit of each selected page"
      );
      Assert.deepEqual(
        history.controller.historyVisits
          .flatMap(card => card.items.map(item => item.url))
          .sort(),
        HISTORY_BULK_URLS.slice(2).sort(),
        "Unselected pages remain"
      );
      Assert.ok(
        await PlacesUtils.bookmarks.fetch(bookmark.guid),
        "Deleting history preserves the existing bookmark"
      );
    });
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_history_select_all_and_open_warning() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.tabs.warnOnOpen", true],
      ["browser.tabs.maxOpenBeforeWarn", 2],
    ],
  });
  try {
    await withHistoryBulkFixture(async (history, browser) => {
      const first = history.getNodesInOrder()[0];
      await clickHistoryNode(history, first, { ctrlKey: true });
      EventUtils.synthesizeKey("a", { accelKey: true }, browser.contentWindow);
      Assert.equal(
        history.treeView.getSelectedTabItems().length,
        5,
        "Select all covers every expanded date group"
      );
      Assert.equal(
        history.selectedHistory.length,
        4,
        "Opening uses distinct pages rather than duplicate visits"
      );
      const win = browser.documentGlobal;
      const loadTabs = sinon.stub(win.gBrowser, "loadTabs").returns([]);
      try {
        let dialog = BrowserTestUtils.promiseAlertDialogOpen("cancel");
        await Promise.all([
          history.openSelectedInTabs(new win.MouseEvent("click")),
          dialog,
        ]);
        Assert.ok(
          loadTabs.notCalled,
          "Canceling the warning does not open any tabs"
        );
        dialog = BrowserTestUtils.promiseAlertDialogOpen("accept");
        await Promise.all([
          history.openSelectedInTabs(new win.MouseEvent("click")),
          dialog,
        ]);
        Assert.ok(loadTabs.calledOnce, "Accepting opens one set of tabs");
        Assert.deepEqual(
          Array.from(loadTabs.firstCall.args[0]).sort(),
          [...HISTORY_BULK_URLS].sort(),
          "Every selected page is opened once"
        );
        Assert.ok(
          !loadTabs.firstCall.args[1].replace,
          "Opening does not replace the management tab"
        );
      } finally {
        loadTabs.restore();
      }
      const collapsed = first.list.closest("card-container");
      collapsed.summaryEl.click();
      await TestUtils.waitForCondition(
        () => !collapsed.isExpanded,
        "The date group collapsed"
      );
      Assert.ok(
        history.treeView
          .getSelectedTabItems()
          .every(
            item =>
              !collapsed
                .querySelector("view-tree-list")
                .tabItems.some(hidden => hidden.guid === item.guid)
          ),
        "Collapsing a group releases its selection"
      );
    });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_history_bookmark_selected_pages() {
  let folderGuid;
  try {
    await withHistoryBulkFixture(async (history, browser) => {
      const first = history.getNodesInOrder()[0];
      await clickHistoryNode(history, first, { ctrlKey: true });
      EventUtils.synthesizeKey("a", { accelKey: true }, browser.contentWindow);
      const dialog = BrowserTestUtils.promiseAlertDialogOpen(
        null,
        "chrome://browser/content/places/bookmarkProperties.xhtml",
        {
          isSubDialog: true,
          callback: async win => {
            await win.document.mozSubdialogReady;
            win.document.querySelector("dialog").acceptDialog();
          },
        }
      );
      await Promise.all([history.bookmarkSelected(), dialog]);
      const bookmarks = [];
      for (const url of HISTORY_BULK_URLS) {
        const bookmark = await PlacesUtils.bookmarks.fetch({ url });
        Assert.ok(bookmark, "The selected page was bookmarked");
        bookmarks.push(bookmark);
        folderGuid ??= bookmark.parentGuid;
      }
      Assert.ok(
        bookmarks.every(bookmark => bookmark.parentGuid === folderGuid),
        "Selected pages share the new bookmark folder"
      );
      const tree = await PlacesUtils.promiseBookmarksTree(folderGuid);
      Assert.equal(
        tree.children.length,
        4,
        "The repeated history page creates only one bookmark"
      );
    });
  } finally {
    if (folderGuid) {
      await PlacesUtils.bookmarks.remove(folderGuid);
    }
  }
});

add_task(async function test_history_keyboard_activation_opens_once() {
  await withHistoryBulkFixture(async (history, browser) => {
    const node = history.getNodesInOrder()[0];
    await clickHistoryNode(history, node, { ctrlKey: true });
    const win = browser.documentGlobal;
    const openLink = sinon.stub(win, "openTrustedLinkIn");
    try {
      node.domNode.mainEl.focus();
      EventUtils.synthesizeKey("KEY_Enter", {}, browser.contentWindow);
      Assert.ok(
        openLink.calledOnce,
        "One Enter activation opens exactly one page"
      );
      Assert.equal(
        openLink.firstCall.args[0],
        node.item.url,
        "The focused history page is opened"
      );
    } finally {
      openLink.restore();
    }
  });
});

add_task(async function test_management_preserves_browser_shortcuts() {
  const { BookmarksTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/BookmarksTestUtils.sys.mjs"
  );
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Browser shortcut fixture",
    url: "https://example.com/browser-shortcut-fixture",
  });
  const assertShortcutsPassThrough = row => {
    for (const options of [
      { key: "A", code: "KeyA", ctrlKey: true, shiftKey: true },
      { key: "C", code: "KeyC", ctrlKey: true, shiftKey: true },
      { key: "Delete", code: "Delete", ctrlKey: true, shiftKey: true },
      { key: "ArrowLeft", code: "ArrowLeft", altKey: true },
      { key: "Delete", code: "Delete", altKey: true },
    ]) {
      const event = new row.documentGlobal.KeyboardEvent("keydown", {
        bubbles: true,
        composed: true,
        cancelable: true,
        ...options,
      });
      row.dispatchEvent(event);
      Assert.ok(
        !event.defaultPrevented,
        `${options.key} browser shortcut is not consumed by the collection`
      );
    }
  };
  try {
    await withHistoryBulkFixture(async (history, browser) => {
      const node = history.getNodesInOrder()[0];
      await clickHistoryNode(history, node, { ctrlKey: true });
      assertShortcutsPassThrough(node.domNode);
      const { component } = await BookmarksTestUtils.showBookmarks(
        browser.documentGlobal
      );
      await component.showInFolder(bookmark.guid);
      const bookmarkNode = component
        .getNodesInOrder()
        .find(item => item.item.guid === bookmark.guid);
      await TestUtils.waitForCondition(
        () => bookmarkNode.domNode,
        "The bookmark shortcut fixture rendered"
      );
      assertShortcutsPassThrough(bookmarkNode.domNode);
    });
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_history_sort_transition_releases_selection() {
  await withHistoryBulkFixture(async (history, browser) => {
    let node = history.getNodesInOrder()[0];
    await clickHistoryNode(history, node, { ctrlKey: true });
    EventUtils.synthesizeMouseAtCenter(
      history.sortInputs[1],
      {},
      browser.contentWindow
    );
    await TestUtils.waitForCondition(
      () => history.controller.historyCache.sortOption === "site",
      "Site grouping loaded"
    );
    Assert.equal(
      history.treeView.selectedRows.size,
      0,
      "Changing grouping clears selection"
    );
    await history.updateComplete;
    node = history.getNodesInOrder()[0];
    await clickHistoryNode(history, node, { ctrlKey: true });
    EventUtils.synthesizeMouseAtCenter(
      history.sortInputs[0],
      {},
      browser.contentWindow
    );
    await TestUtils.waitForCondition(
      () => history.controller.historyCache.sortOption === "date",
      "Date grouping loaded again"
    );
    await history.updateComplete;
    Assert.equal(
      history.treeView.selectedRows.size,
      0,
      "Returning to date grouping clears selection"
    );
    Assert.equal(
      history.getNodesInOrder().length,
      5,
      "All grouped visits remain available after both transitions"
    );
  });
});

async function withHistoryGroupFixture(entries, callback) {
  await PlacesUtils.history.clear();
  await PlacesUtils.history.insertMany(entries);
  try {
    await withDefaultHistoryView({}, async browser => {
      const history =
        await browser.documentGlobal.FirefoxViewHandler.getView("history");
      history.controller.profileAge = 8;
      await TestUtils.waitForCondition(
        () =>
          history.controller.totalVisitsCount ===
          entries.reduce((count, entry) => count + entry.visits.length, 0),
        "Every fixture day is loaded"
      );
      await history.updateComplete;
      await callback(history, browser);
    });
  } finally {
    await PlacesUtils.history.clear();
  }
}

async function openHistoryGroupMenu(history, browser, group) {
  const index = history.controller.historyVisits.indexOf(group);
  const card = history.lists[index].closest("card-container");
  const button = card.querySelector("moz-button[slot=secondary-header]");
  button.scrollIntoView({ block: "center" });
  const shown = BrowserTestUtils.waitForEvent(history.panelList, "shown");
  EventUtils.synthesizeMouseAtCenter(button, {}, browser.contentWindow);
  await shown;
  await history.updateComplete;
  return card;
}

async function deleteHistoryGroupFromMenu(history) {
  const command = history.panelList.querySelector(
    '[data-l10n-id="firefoxview-history-delete-period"], ' +
      '[data-l10n-id="firefoxview-history-delete-sites"], ' +
      '[data-l10n-id="firefoxview-history-delete-local-files"]'
  );
  const priorCache = history.controller.historyCache;
  command.click();
  await TestUtils.waitForCondition(
    () =>
      !history.contextGroup && history.controller.historyCache !== priorCache,
    "The history observer refreshed the deleted group"
  );
}

add_task(async function test_history_delete_day_group() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const before = new Date(start - 1);
  const shared = "https://example.com/history-group-shared";
  const midnight = "https://example.com/history-group-midnight";
  const witness = "https://example.net/history-group-before";
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: shared,
    title: "Preserve this bookmark",
  });
  try {
    await withHistoryGroupFixture(
      [
        { url: shared, visits: [{ date: start }, { date: before }] },
        { url: midnight, visits: [{ date: start }] },
        { url: witness, visits: [{ date: before }] },
      ],
      async (history, browser) => {
        const group = history.controller.historyVisits.find(entry =>
          entry.items.some(item => item.url === midnight)
        );
        const card =
          history.lists[
            history.controller.historyVisits.indexOf(group)
          ].closest("card-container");
        card.summaryEl.click();
        await TestUtils.waitForCondition(() => !card.isExpanded);
        await openHistoryGroupMenu(history, browser, group);
        Assert.ok(!card.isExpanded, "Group actions do not expand the card");
        Assert.equal(
          history.contextPages.length,
          2,
          "A collapsed group exposes all of its pages"
        );
        await deleteHistoryGroupFromMenu(history);
        Assert.ok(
          !(await PlacesUtils.history.hasVisits(shared)),
          "All visits of a matching page are removed"
        );
        Assert.ok(
          !(await PlacesUtils.history.hasVisits(midnight)),
          "The start of the period is included"
        );
        Assert.ok(
          await PlacesUtils.history.hasVisits(witness),
          "The preceding period is preserved"
        );
        Assert.ok(
          await PlacesUtils.bookmarks.fetch(bookmark.guid),
          "The bookmark remains after history removal"
        );
      }
    );
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_history_delete_month_group() {
  const now = new Date();
  const begin = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const end = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const urls = ["begin", "end", "before", "after"].map(
    part => `https://example.com/history-month-${part}`
  );
  await withHistoryGroupFixture(
    [
      { url: urls[0], visits: [{ date: begin }] },
      { url: urls[1], visits: [{ date: new Date(end - 1) }] },
      { url: urls[2], visits: [{ date: new Date(begin - 1) }] },
      { url: urls[3], visits: [{ date: end }] },
    ],
    async (history, browser) => {
      await PlacesUtils.withConnectionWrapper(
        "history group boundary fixture",
        db =>
          db.execute(
            `UPDATE moz_historyvisits SET visit_date = :date
           WHERE place_id = (SELECT id FROM moz_places WHERE url = :url)`,
            { date: PlacesUtils.toPRTime(end) - 1, url: urls[1] }
          )
      );
      const group = history.controller.historyVisits.find(entry =>
        entry.items.some(item => item.url === urls[0])
      );
      await openHistoryGroupMenu(history, browser, group);
      await deleteHistoryGroupFromMenu(history);
      for (const url of urls.slice(0, 2)) {
        Assert.ok(
          !(await PlacesUtils.history.hasVisits(url)),
          "Both ends of the month are removed"
        );
      }
      for (const url of urls.slice(2)) {
        Assert.ok(
          await PlacesUtils.history.hasVisits(url),
          "Adjacent months are preserved"
        );
      }
    }
  );
});

add_task(async function test_history_delete_site_group() {
  const urls = [
    "https://example.com/history-site",
    "https://example.com:8080/history-site",
    "https://sub.example.com/history-site",
    "https://example.net/history-site",
    "https://[::1]/history-site",
    "https://[::1]:8080/history-site",
    "file:///tmp/firefox-view-history-group.html",
  ];
  await withHistoryGroupFixture(
    urls.map(url => ({ url, visits: [{ date: new Date() }] })),
    async (history, browser) => {
      EventUtils.synthesizeMouseAtCenter(
        history.sortInputs[1],
        {},
        browser.contentWindow
      );
      await TestUtils.waitForCondition(
        () => history.controller.historyCache.sortOption === "site"
      );
      await history.updateComplete;
      for (const [target, removed] of [
        [urls[0], urls.slice(0, 3)],
        [urls[4], urls.slice(4, 6)],
        [urls[6], [urls[6]]],
      ]) {
        const group = history.controller.historyVisits.find(entry =>
          entry.items.some(item => item.url === target)
        );
        await openHistoryGroupMenu(history, browser, group);
        await deleteHistoryGroupFromMenu(history);
        for (const url of removed) {
          Assert.ok(
            !(await PlacesUtils.history.hasVisits(url)),
            "The selected site's full history is removed"
          );
        }
        Assert.ok(
          await PlacesUtils.history.hasVisits(urls[3]),
          "An unrelated site remains"
        );
        await history.updateComplete;
      }
    }
  );
});

add_task(async function test_history_group_menu_ownership() {
  await withHistoryBulkFixture(async (history, browser) => {
    const first = history.getNodesInOrder()[0];
    await clickHistoryNode(history, first, { ctrlKey: true });
    const group = history.controller.historyVisits.find(
      entry => !entry.items.some(item => item.guid === first.item.guid)
    );
    await openHistoryGroupMenu(history, browser, group);
    Assert.deepEqual(
      Array.from(history.contextPages, item => item.url).sort(),
      [...new Set(group.items.map(item => item.url))].sort(),
      "Group commands use that group's pages instead of the unrelated row selection"
    );
    const copiedURLs = history.contextPages
      .map(item => item.url)
      .sort()
      .join("\n");
    await SimpleTest.promiseClipboardChange(
      text => text.split(/\r?\n/).sort().join("\n") === copiedURLs,
      () =>
        history.panelList
          .querySelector('[data-l10n-id="fxviewtabrow-copy-link"]')
          .click()
    );
    const row = first.domNode;
    history.selectContextRow(row);
    Assert.deepEqual(
      Array.from(history.contextPages, item => item.url),
      [first.item.url],
      "Row commands reclaim their selection after group commands"
    );
    await openHistoryGroupMenu(history, browser, group);
    EventUtils.synthesizeMouseAtCenter(
      history.sortInputs[1],
      {},
      browser.contentWindow
    );
    await TestUtils.waitForCondition(
      () => history.controller.historyCache.sortOption === "site"
    );
    Assert.ok(
      !history.contextGroup,
      "Changing grouping clears the prior group command target"
    );
  });
});

const HISTORY_ORDER_URLS = ["c", "a", "b"].map(
  suffix => `https://example.com/history-order-${suffix}`
);
const HISTORY_ORDER_TITLES = ["Page 10", "Page 2", "Zed"];
const HISTORY_ORDER_COUNTS = [3, 1, 2];

async function withHistoryOrderingFixture(callback) {
  await withHistoryGroupFixture(
    HISTORY_ORDER_URLS.map((url, index) => ({
      url,
      title: HISTORY_ORDER_TITLES[index],
      visits: Array.from(
        { length: HISTORY_ORDER_COUNTS[index] },
        (_, visit) => ({
          date: new Date(2024, 0, [1, 5, 3][index] + visit, 12),
        })
      ),
    })),
    callback
  );
}

async function chooseHistoryOrder(history, browser, value) {
  const input = Array.from(history.sortInputs).find(
    option => option.value === value
  );
  EventUtils.synthesizeMouseAtCenter(input, {}, browser.contentWindow);
  await TestUtils.waitForCondition(
    () => history.controller.historyCache.sortOption === value,
    "The selected ordering finished loading"
  );
  await history.updateComplete;
}

async function reverseHistoryOrder(history, browser) {
  const descending = !history.controller.sortDescending;
  const direction = history.shadowRoot.getElementById("history-sort-direction");
  direction.value = descending ? "descending" : "ascending";
  direction.dispatchEvent(
    new browser.contentWindow.Event("change", { bubbles: true })
  );
  await TestUtils.waitForCondition(
    () => history.controller.historyCache.sortDescending === descending,
    "The changed direction finished loading"
  );
  await history.updateComplete;
}

add_task(async function test_history_ordering_and_visit_metadata() {
  await withHistoryOrderingFixture(async (history, browser) => {
    history.columns.setVisible("visitCount", true);
    await history.updateComplete;
    for (const [field, expected] of [
      ["title", [1, 0, 2]],
      ["url", [1, 2, 0]],
      ["lastvisited", [1, 2, 0]],
      ["mostvisited", [0, 2, 1]],
    ]) {
      await chooseHistoryOrder(history, browser, field);
      Assert.equal(
        history.cards.length,
        1,
        "An ungrouped list contains the complete history"
      );
      Assert.deepEqual(
        Array.from(history.controller.historyVisits[0].items, item => item.url),
        expected.map(index => HISTORY_ORDER_URLS[index]),
        `All pages follow ${field} ordering`
      );
      const nodes = history.getNodesInOrder();
      await clickHistoryNode(history, nodes[0], { ctrlKey: true });
      await reverseHistoryOrder(history, browser);
      Assert.equal(
        history.selectedHistory.length,
        0,
        "Reordering clears the previous range selection"
      );
      Assert.deepEqual(
        Array.from(history.controller.historyVisits[0].items, item => item.url),
        [...expected].reverse().map(index => HISTORY_ORDER_URLS[index]),
        "The opposite direction contains the same pages in reverse order"
      );
      await history.lists[0].updateComplete;
      for (const row of history.lists[0].rowEls) {
        const index = HISTORY_ORDER_URLS.indexOf(row.url);
        Assert.equal(
          row.title,
          HISTORY_ORDER_TITLES[index],
          "The page title is retained"
        );
        Assert.equal(
          row.visitCount,
          HISTORY_ORDER_COUNTS[index],
          "Visits from all days are counted"
        );
        Assert.equal(
          row.time,
          new Date(2024, 0, [3, 5, 4][index], 12).getTime(),
          "The date is the page's most recent visit"
        );
        const count = row.shadowRoot.querySelector('[data-field="visitCount"]');
        Assert.equal(
          Number(
            count.querySelector(".management-cell-value").textContent.trim()
          ),
          HISTORY_ORDER_COUNTS[index],
          "The visit count is available in the row metadata"
        );
      }
    }
    await PlacesUtils.history.clear();
    await TestUtils.waitForCondition(() => history.controller.isHistoryEmpty);
    await history.updateComplete;
    Assert.ok(
      history.emptyState,
      "Clearing the flat list exposes the history empty state"
    );
  });
});

add_task(async function test_history_ordering_live_changes_and_search() {
  await withHistoryOrderingFixture(async (history, browser) => {
    await chooseHistoryOrder(history, browser, "mostvisited");
    await PlacesUtils.history.insert({
      url: HISTORY_ORDER_URLS[1],
      visits: Array.from({ length: 3 }, (_, index) => ({
        date: new Date(Date.now() - index),
      })),
    });
    await TestUtils.waitForCondition(
      () =>
        history.controller.historyVisits[0].items[0].url ===
          HISTORY_ORDER_URLS[1] &&
        history.controller.historyVisits[0].items[0].visitCount === 4,
      "A new visit reorders the live visit-count list"
    );
    await chooseHistoryOrder(history, browser, "title");
    await PlacesUtils.history.insert({
      url: HISTORY_ORDER_URLS[0],
      title: "First page",
      visits: [{ date: new Date(2024, 0, 3, 12, 1) }],
    });
    await TestUtils.waitForCondition(
      () => history.controller.historyVisits[0].items[0].title === "First page",
      "A title change reorders the live name list"
    );
    history.searchTextbox.focus();
    EventUtils.sendString("history-order", browser.contentWindow);
    await TestUtils.waitForCondition(
      () => history.controller.searchResults?.length === 3
    );
    await chooseHistoryOrder(history, browser, "url");
    Assert.deepEqual(
      Array.from(history.controller.searchResults, item => item.url),
      [1, 2, 0].map(index => HISTORY_ORDER_URLS[index]),
      "Search results follow the selected field"
    );
    await reverseHistoryOrder(history, browser);
    Assert.deepEqual(
      Array.from(history.controller.searchResults, item => item.url),
      [0, 2, 1].map(index => HISTORY_ORDER_URLS[index]),
      "Search results follow the selected direction"
    );
    history.searchTextbox.select();
    EventUtils.synthesizeKey("KEY_Backspace", {}, browser.contentWindow);
    await TestUtils.waitForCondition(
      () => !history.controller.historyCache.searchQuery
    );
    for (const field of [
      "date",
      "site",
      "title",
      "lastvisited",
      "mostvisited",
    ]) {
      const input = Array.from(history.sortInputs).find(
        option => option.value === field
      );
      EventUtils.synthesizeMouseAtCenter(input, {}, browser.contentWindow);
    }
    await TestUtils.waitForCondition(
      () =>
        history.controller.historyCache.sortOption === "mostvisited" &&
        history.controller.historyVisits[0].items.length === 3,
      "Rapid grouping and ordering changes retain one row per page"
    );
    Assert.equal(
      history.controller.historyVisits[0].items[0].url,
      HISTORY_ORDER_URLS[1],
      "The final sort owns the displayed results"
    );
  });
});

add_task(async function test_history_columns_tags_and_persistent_order() {
  const bookmarks = [];
  const tags = ["column-tag-c", "column-tag-a", "column-tag-b"];
  try {
    for (const [index, url] of HISTORY_ORDER_URLS.entries()) {
      bookmarks.push(
        await PlacesUtils.bookmarks.insert({
          parentGuid: PlacesUtils.bookmarks.unfiledGuid,
          url,
        })
      );
      PlacesUtils.tagging.tagURI(Services.io.newURI(url), [tags[index]]);
    }
    await withHistoryOrderingFixture(async (history, browser) => {
      const settings = history.shadowRoot.querySelector(
        ".management-column-options"
      );
      settings.open = true;
      const checkbox = settings.querySelector(
        '[data-column="visitCount"] input[type="checkbox"]'
      );
      checkbox.scrollIntoView({ block: "nearest" });
      EventUtils.synthesizeMouseAtCenter(checkbox, {}, browser.contentWindow);
      const width = settings.querySelector(
        '[data-column="tags"] input[type="number"]'
      );
      width.value = "196";
      width.dispatchEvent(
        new browser.contentWindow.Event("change", { bubbles: true })
      );
      await chooseHistoryOrder(history, browser, "tags");
      Assert.deepEqual(
        Array.from(history.controller.historyVisits[0].items, item => item.url),
        [HISTORY_ORDER_URLS[1], HISTORY_ORDER_URLS[2], HISTORY_ORDER_URLS[0]],
        "Tags can order the complete history"
      );
      PlacesUtils.tagging.untagURI(Services.io.newURI(HISTORY_ORDER_URLS[1]), [
        tags[1],
      ]);
      PlacesUtils.tagging.tagURI(Services.io.newURI(HISTORY_ORDER_URLS[1]), [
        "column-tag-z",
      ]);
      await TestUtils.waitForCondition(
        () =>
          history.controller.historyVisits[0].items[2]?.tags === "column-tag-z"
      );
      await history.updateComplete;
      await history.lists[0].updateComplete;
      for (const row of history.lists[0].rowEls) {
        await row.updateComplete;
        Assert.equal(
          row.shadowRoot
            .querySelector('[data-field="tags"] .management-cell-value')
            .textContent.trim(),
          row.managementItem.tags,
          "Every visible history row displays its current tags"
        );
      }
      const loaded = BrowserTestUtils.browserLoaded(browser);
      browser.reload();
      await loaded;
      const reopened =
        await browser.documentGlobal.FirefoxViewHandler.getView("history");
      await TestUtils.waitForCondition(
        () => reopened.controller.historyCache.sortOption === "tags"
      );
      Assert.equal(
        reopened.controller.sortDescending,
        false,
        "Reloading restores the chosen direction"
      );
      Assert.equal(
        reopened.columns.columns.find(column => column.field === "tags").width,
        196,
        "History column widths survive reload"
      );
      Assert.ok(
        reopened.columns.visibleColumns.some(
          column => column.field === "visitCount"
        ),
        "History column visibility survives reload"
      );
      Assert.deepEqual(
        Array.from(
          reopened.controller.historyVisits[0].items,
          item => item.url
        ),
        [HISTORY_ORDER_URLS[2], HISTORY_ORDER_URLS[0], HISTORY_ORDER_URLS[1]],
        "Reloading preserves tag ordering with current data"
      );
      reopened.onSearchQuery({ detail: { query: "column-tag-z" } });
      await TestUtils.waitForCondition(
        () => reopened.controller.historyCache.searchQuery === "column-tag-z"
      );
      Assert.deepEqual(
        Array.from(reopened.controller.searchResults, item => item.url),
        [HISTORY_ORDER_URLS[1]],
        "History search finds tag text that is absent from the URL and page title"
      );
    });
  } finally {
    for (const [index, bookmark] of bookmarks.entries()) {
      PlacesUtils.tagging.untagURI(
        Services.io.newURI(HISTORY_ORDER_URLS[index]),
        [tags[index], "column-tag-z"]
      );
      await PlacesUtils.bookmarks.remove(bookmark.guid);
    }
  }
});

add_task(async function test_same_search_keeps_latest_metadata_refresh() {
  await withHistoryOrderingFixture(async history => {
    const pending = [];
    const search = sinon
      .stub(history.controller.placesQuery, "searchHistory")
      .callsFake(() => new Promise(resolve => pending.push(resolve)));
    try {
      history.controller.searchQuery = "same-search";
      const first = history.controller.updateCache();
      const latest = history.controller.updateCache();
      await TestUtils.waitForCondition(() => pending.length === 2);
      const item = {
        date: new Date(),
        title: "Same search result",
        url: HISTORY_ORDER_URLS[0],
        guid: "refresh_____",
        visitCount: 1,
      };
      pending[1]([{ ...item, tags: "newest-tags" }]);
      await latest;
      pending[0]([{ ...item, tags: "older-tags" }]);
      await first;
      Assert.equal(
        history.controller.searchResults[0].tags,
        "newest-tags",
        "An older same-search snapshot cannot replace newer metadata"
      );
    } finally {
      search.restore();
    }
  });
});

add_task(async function test_forget_site_scope_and_cancellation() {
  const target = "https://news.example.com/forget-site-scope";
  const sibling = "https://shop.example.com/forget-site-scope";
  const unrelated = "https://notexample.com/forget-site-scope";
  const lookalike = "https://example.com.invalid/forget-site-scope";
  const local = "file:///tmp/firefox-forget-site-scope.html";
  const ip = "https://127.0.0.1/forget-site-scope";
  const ipv6 = "https://[::1]/forget-site-scope";
  const localhost = "https://localhost/forget-site-scope";
  const urls = [
    target,
    sibling,
    unrelated,
    lookalike,
    local,
    ip,
    ipv6,
    localhost,
  ];
  const { ForgetAboutSite } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/forgetaboutsite/ForgetAboutSite.sys.mjs"
  );
  const forget = sinon.spy(ForgetAboutSite, "removeDataFromBaseDomain");
  await PlacesUtils.history.clear();
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: target,
    title: "Preserved site bookmark",
  });
  try {
    await PlacesUtils.history.insertMany(
      urls.map(url => ({ url, visits: [{ date: new Date() }] }))
    );
    await withDefaultHistoryView({}, async browser => {
      try {
        const win = browser.contentWindow;
        await navigateToViewAndWait(win.document, "history");
        const view = win.document.querySelector("view-history");
        await TestUtils.waitForCondition(
          () => view.controller.totalVisitsCount === urls.length
        );
        const openMenu = async url => {
          const row = await TestUtils.waitForCondition(
            () =>
              view.getNodesInOrder().find(node => node.item.url === url)
                ?.domNode
          );
          const shown = BrowserTestUtils.waitForEvent(view.panelList, "shown");
          EventUtils.synthesizeMouseAtCenter(row.secondaryButtonEl, {}, win);
          await shown;
          await view.updateComplete;
          return view.panelList.querySelector(
            '[data-l10n-id="firefoxview-history-context-forget-site"]'
          );
        };
        const openDialog = async option => {
          const opened = BrowserTestUtils.promiseAlertDialogOpen(
            null,
            "chrome://browser/content/places/clearDataForSite.xhtml",
            { isSubDialog: true }
          );
          EventUtils.synthesizeMouseAtCenter(option, {}, win);
          return opened;
        };
        const localOption = await openMenu(local);
        Assert.ok(
          localOption.hidden,
          "Hostless history entries have no forget-site action"
        );
        const hidden = BrowserTestUtils.waitForEvent(view.panelList, "hidden");
        view.panelList.hide();
        await hidden;
        for (const [url, expectedDomain] of [
          [target, "example.com"],
          [ip, "127.0.0.1"],
          [ipv6, "::1"],
          [localhost, "localhost"],
        ]) {
          const option = await openMenu(url);
          Assert.ok(
            !option.hidden,
            "A host-based history entry can be forgotten"
          );
          const dialog = await openDialog(option);
          const args = dialog.arguments[0];
          Assert.equal(
            args.hostOrBaseDomain,
            expectedDomain,
            "Confirmation shows the actual site scope, including IP and single-label hosts"
          );
          const closed = BrowserTestUtils.waitForEvent(dialog, "unload");
          dialog.document.querySelector("dialog").getButton("cancel").click();
          await closed;
          Assert.ok(
            forget.notCalled,
            "Cancellation never calls the data cleaner"
          );
        }
        for (const url of urls) {
          Assert.ok(
            await PlacesUtils.history.hasVisits(url),
            "Cancellation preserves every history entry"
          );
        }
        const option = await openMenu(target);
        const dialog = await openDialog(option);
        const closed = BrowserTestUtils.waitForEvent(dialog, "unload");
        dialog.document.querySelector("dialog").getButton("accept").click();
        await closed;
        Assert.ok(
          forget.calledOnce,
          "Confirmation calls the retained cleaner once"
        );
        Assert.equal(
          forget.firstCall.args[0],
          "news.example.com",
          "The confirmed host is passed to the retained base-domain normalizer"
        );
        await forget.firstCall.returnValue;
        Assert.ok(
          !(await PlacesUtils.history.hasVisits(target)),
          "The selected subdomain history is removed"
        );
        Assert.ok(
          !(await PlacesUtils.history.hasVisits(sibling)),
          "Sibling subdomain history shares the confirmed base-domain scope"
        );
        for (const url of [unrelated, lookalike, local, ip, ipv6, localhost]) {
          Assert.ok(
            await PlacesUtils.history.hasVisits(url),
            "Unrelated hosts, lookalikes, files and IP addresses retain their history"
          );
        }
        Assert.ok(
          await PlacesUtils.bookmarks.fetch(bookmark.guid),
          "Forgetting a site preserves its bookmark"
        );
      } finally {
        BrowserTestUtils.removeTab(gBrowser.getTabForBrowser(browser));
      }
    });
  } finally {
    forget.restore();
    await PlacesUtils.history.clear();
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_new_navigation_cancels_pending_virtual_focus() {
  const now = new Date();
  const earlier = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
    12
  );
  await withHistoryGroupFixture(
    [
      {
        url: "https://example.com/tree-focus/current",
        visits: [{ date: now }],
      },
      ...Array.from({ length: 140 }, (_, index) => ({
        url: `https://example.com/tree-focus/${index}`,
        visits: [{ date: earlier }],
      })),
    ],
    async (history, browser) => {
      await TestUtils.waitForCondition(
        () => history.treeView.treeNodes[0]?.domNode,
        "The first history row is rendered"
      );
      const nodes = history.treeView.treeNodes;
      const first = nodes[0];
      const last = nodes.at(-1);
      isnot(first.list, last.list, "The rows belong to different day groups");
      const root = last.list.rootVirtualListEl;
      root.isVisible = true;
      await root.updateComplete;
      const chunk = root.getSubListForItem(last.index);
      chunk.isVisible = false;
      await chunk.updateComplete;
      ok(!last.domNode, "The last row requires virtual rendering");

      const pending = Promise.withResolvers();
      const entered = Promise.withResolvers();
      const originalUpdate = last.list.getUpdateComplete.bind(last.list);
      let held = false;
      const update = sinon
        .stub(last.list, "getUpdateComplete")
        .callsFake(() => {
          if (!held) {
            held = true;
            entered.resolve();
            return pending.promise;
          }
          return originalUpdate();
        });
      try {
        first.domNode.focus();
        EventUtils.synthesizeKey("KEY_End", {}, browser.contentWindow);
        await entered.promise;
        EventUtils.synthesizeKey("KEY_Home", {}, browser.contentWindow);
        await TestUtils.waitForCondition(
          () => history.treeView.isActiveNode(first.list, first.item.guid),
          "The newer navigation owns the first row"
        );
        pending.resolve();
        await last.list.updateComplete;
        await root.updateComplete;
        await last.list.requestVirtualListUpdate();
        await TestUtils.waitForTick();
        ok(
          isActiveElement(first.domNode),
          "The older request cannot steal focus"
        );
        ok(
          history.treeView.isActiveNode(first.list, first.item.guid),
          "The tab stop agrees with the focused row"
        );
        ok(!root.isAlwaysVisible, "Canceled focus leaves no forced rendering");
      } finally {
        pending.resolve();
        update.restore();
      }
    }
  );
});
