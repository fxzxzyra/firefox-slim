/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_setup(async () => {
  await SpecialPowers.pushPrefEnv({
    set: [["test.wait300msAfterTabSwitch", true]],
  });

  registerCleanupFunction(async () => {
    await SpecialPowers.popPrefEnv();
    clearHistory();
  });
});

add_task(async function firefox_view_entered_telemetry() {
  Services.fog.testResetFOG();
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    let selectedEvents =
      Glean.firefoxviewNext.tabSelectedToolbarbutton.testGetValue();
    Assert.equal(1, selectedEvents.length, "Expected 1 selected event.");
    let enteredEvents = Glean.firefoxviewNext.enteredFirefoxview.testGetValue();
    Assert.equal(1, enteredEvents.length, "Expected 1 entered event.");
    Assert.deepEqual({ page: "recentbrowsing" }, enteredEvents[0].extra);

    await navigateToViewAndWait(document, "recentlyclosed");
    Services.fog.testResetFOG();
    await BrowserTestUtils.openNewForegroundTab(gBrowser, "about:robots");
    is(
      gBrowser.selectedBrowser.currentURI.spec,
      "about:robots",
      "The selected tab is about:robots"
    );
    await switchToFxViewTab(browser.documentGlobal);

    selectedEvents =
      Glean.firefoxviewNext.tabSelectedToolbarbutton.testGetValue();
    Assert.equal(1, selectedEvents.length, "Expected 1 selected event.");
    enteredEvents = Glean.firefoxviewNext.enteredFirefoxview.testGetValue();
    Assert.equal(1, enteredEvents.length, "Expected 1 entered event.");
    Assert.deepEqual({ page: "recentlyclosed" }, enteredEvents[0].extra);

    // clean up extra tabs
    while (gBrowser.tabs.length > 1) {
      BrowserTestUtils.removeTab(gBrowser.tabs.at(-1));
    }
  });
});

add_task(async function test_collapse_and_expand_card() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;

    // Test using Recently Closed card on Recent Browsing page
    let recentlyClosedComponent = document.querySelector(
      "view-recentlyclosed[slot=recentlyclosed]"
    );
    await TestUtils.waitForCondition(
      () => recentlyClosedComponent.fullyUpdated,
      "The recently closed component to be fully updated"
    );
    let cardContainer = recentlyClosedComponent.cardEl;
    is(
      cardContainer.isExpanded,
      true,
      "The card-container is expanded initially"
    );
    Services.fog.testResetFOG();
    // Click the summary to collapse the details disclosure
    EventUtils.synthesizeMouseAtCenter(cardContainer.summaryEl, {}, content);
    is(
      cardContainer.detailsEl.hasAttribute("open"),
      false,
      "The card-container is collapsed"
    );
    await Services.fog.testFlushAllChildren();
    Assert.equal(
      1,
      Glean.firefoxviewNext.cardCollapsedCardContainer.testGetValue().length
    );
    // Click the summary again to expand the details disclosure
    EventUtils.synthesizeMouseAtCenter(cardContainer.summaryEl, {}, content);
    is(
      cardContainer.detailsEl.hasAttribute("open"),
      true,
      "The card-container is expanded"
    );
    await Services.fog.testFlushAllChildren();
    Assert.equal(
      1,
      Glean.firefoxviewNext.cardExpandedCardContainer.testGetValue().length
    );
  });
});

add_task(async function test_change_page_telemetry() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    Services.fog.testResetFOG();
    await navigateToViewAndWait(document, "recentlyclosed");
    let changePageEvents =
      Glean.firefoxviewNext.changePageNavigation.testGetValue();
    Assert.equal(1, changePageEvents.length, "Expected 1 change page event.");
    Assert.deepEqual(
      { page: "recentlyclosed", source: "category-navigation" },
      changePageEvents[0].extra
    );
    await navigateToViewAndWait(document, "recentbrowsing");

    let openTabsComponent = document.querySelector(
      "view-opentabs[slot=opentabs]"
    );
    let cardContainer =
      openTabsComponent.shadowRoot.querySelector("view-opentabs-card").cardEl;
    let viewAllLink = cardContainer.viewAllLink;
    Services.fog.testResetFOG();
    EventUtils.synthesizeMouseAtCenter(viewAllLink, {}, content);
    changePageEvents =
      Glean.firefoxviewNext.changePageNavigation.testGetValue();
    Assert.equal(1, changePageEvents.length, "Expected 1 change page event.");
    Assert.deepEqual(
      { page: "opentabs", source: "view-all" },
      changePageEvents[0].extra
    );
  });
});

add_task(async function test_browser_context_menu_telemetry() {
  const menu = document.getElementById("contentAreaContextMenu");
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    Services.fog.testResetFOG();

    // Test browser context menu options
    const openTabsComponent = document.querySelector("view-opentabs");
    await TestUtils.waitForCondition(
      () =>
        openTabsComponent.shadowRoot.querySelector("view-opentabs-card").tabList
          .rowEls.length,
      "open tabs card tab list to have row elements"
    );
    const [openTabsRow] =
      openTabsComponent.shadowRoot.querySelector("view-opentabs-card").tabList
        .rowEls;
    const promisePopup = BrowserTestUtils.waitForEvent(menu, "popupshown");
    EventUtils.synthesizeMouseAtCenter(
      openTabsRow,
      { type: "contextmenu" },
      content
    );
    await promisePopup;
    const promiseNewWindow = BrowserTestUtils.waitForNewWindow();
    menu.activateItem(menu.querySelector("#context-openlink"));

    await TestUtils.waitForCondition(
      () => Glean.firefoxviewNext.browserContextMenuTabs.testGetValue(),
      "Context-menu event arrives."
    );
    const contextEvents =
      Glean.firefoxviewNext.browserContextMenuTabs.testGetValue();
    Assert.equal(1, contextEvents.length, "Expected 1 context-menu event.");
    Assert.deepEqual(
      { menu_action: "context-openlink", page: "recentbrowsing" },
      contextEvents[0].extra
    );

    // Clean up extra window
    const win = await promiseNewWindow;
    await BrowserTestUtils.closeWindow(win);
  });
});

async function withHistoryEntry(action, task) {
  await PlacesUtils.history.clear();
  try {
    await PlacesUtils.history.insert({
      url: URLs[0],
      visits: [{ date: new Date() }],
    });
    await withFirefoxView({}, async browser => {
      const view =
        await browser.documentGlobal.FirefoxViewHandler.getView("history");
      Services.fog.testResetFOG();
      await task(view);
      const events = Glean.firefoxviewNext.contextMenuTabs.testGetValue();
      Assert.equal(events.length, 1, "Got one context menu event");
      Assert.deepEqual(events[0].extra, {
        menu_action: action,
        data_type: "history",
      });
    });
  } finally {
    await PlacesUtils.history.clear();
  }
}

add_task(async function test_context_menu_window_telemetry() {
  for (const isPrivate of [false, true]) {
    const action = isPrivate ? "open-in-private-window" : "open-in-new-window";
    await withHistoryEntry(action, async view => {
      const menu = await openHistoryRowMenu(view, URLs[0]);
      const selector = isPrivate
        ? '[data-l10n-id="fxviewtabrow-open-in-private-window"]'
        : '[data-l10n-id="fxviewtabrow-open-in-window"]';
      const opened = BrowserTestUtils.waitForNewWindow({ url: URLs[0] });
      EventUtils.synthesizeMouseAtCenter(
        menu.querySelector(selector),
        {},
        view.documentGlobal
      );
      const win = await opened;
      try {
        Assert.equal(PrivateBrowsingUtils.isWindowPrivate(win), isPrivate);
      } finally {
        await BrowserTestUtils.closeWindow(win);
      }
    });
  }
});

add_task(async function test_context_menu_delete_from_history_telemetry() {
  await withHistoryEntry("delete-from-history", async view => {
    const menu = await openHistoryRowMenu(view, URLs[0]);
    EventUtils.synthesizeMouseAtCenter(
      menu.querySelector('[data-l10n-id="firefoxview-history-context-delete"]'),
      {},
      view.documentGlobal
    );
    await TestUtils.waitForCondition(
      () => !view.paused && view.fullyUpdated && !view.getNodesInOrder().length,
      "The deleted visit disappears from history"
    );
    Assert.ok(!(await PlacesUtils.history.hasVisits(URLs[0])));
  });
});

add_task(async function test_context_menu_forget_about_this_site_telemetry() {
  await withHistoryEntry("forget-about-this-site", async view => {
    const dialog = await openForgetSiteDialog(view, URLs[0]);
    await confirmForgetSite(dialog);
  });
});
