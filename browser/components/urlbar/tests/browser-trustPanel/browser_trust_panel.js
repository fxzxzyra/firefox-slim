/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * Test TrustPanel.
 */

"use strict";

/* import-globals-from ../../../../base/content/browser-siteProtections.js */

ChromeUtils.defineESModuleGetters(this, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
  UrlClassifierTestUtils:
    "resource://testing-common/UrlClassifierTestUtils.sys.mjs",
});

const TRACKING_PAGE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://tracking.example.org/browser/browser/base/content/test/browser-protectionsUI/trackingPage.html";

// The http is required here so that the sub iframe is not blocked which prevents the
// cookie test.
const COOKIE_PAGE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://not-tracking.example.com/browser/browser/base/content/test/browser-protectionsUI/cookiePage.html";

const ETP_ACTIVE_ICON = 'url("chrome://browser/skin/trust-icon-active.svg")';
const ETP_DISABLED_ICON =
  'url("chrome://browser/skin/trust-icon-disabled.svg")';
const INSECURE_ICON = 'url("chrome://browser/skin/trust-icon-insecure.svg")';
const TEST_ORIGIN = "https://example.com";

add_setup(async function setup() {
  await SpecialPowers.pushPrefEnv({
    set: [
      // Hover previews can block opening the trustpanel.
      ["browser.tabs.hoverPreview.enabled", false],
    ],
  });
  registerCleanupFunction(async () => {
    await PlacesUtils.history.clear();
  });
});

let urlbarBtn = win => win.document.getElementById("trust-icon");
let urlbarLabel = win => win.document.getElementById("trust-label");
let urlbarIcon = win =>
  gBrowser.documentGlobal
    .getComputedStyle(urlbarBtn(win))
    .getPropertyValue("list-style-image");

async function toggleETP(tab) {
  let popupShown = BrowserTestUtils.waitForEvent(window.document, "popupshown");
  EventUtils.synthesizeMouseAtCenter(urlbarBtn(window), {}, window);
  await popupShown;

  let waitForReload = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  EventUtils.synthesizeMouseAtCenter(
    window.document.getElementById("trustpanel-toggle"),
    {},
    window
  );
  await waitForReload;
}

add_task(async function basic_test() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://example.com",
    waitForLoad: true,
  });

  // The icon starts in the neutral "scanning" state and resolves to the trusted
  // icon once the settle window elapses, so wait for that rather than the first
  // non-empty icon.
  await TestUtils.waitForCondition(
    () => urlbarIcon(window) == ETP_ACTIVE_ICON,
    "Showing trusted icon"
  );

  Assert.equal(
    window.document
      .getElementById("trust-icon-container")
      .getAttribute("tooltiptext"),
    "Verified by: Mozilla Testing",
    "Tooltip has been set"
  );

  Assert.ok(
    !BrowserTestUtils.isVisible(urlbarLabel(window)),
    "Not showing Not Secure label"
  );

  await toggleETP(tab);
  await TestUtils.waitForCondition(
    () => urlbarIcon(window) == ETP_DISABLED_ICON,
    "Showing ETP disabled icon"
  );

  await toggleETP(tab);
  await TestUtils.waitForCondition(
    () => urlbarIcon(window) == ETP_ACTIVE_ICON,
    "Showing trusted icon"
  );

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_notsecure_label() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    // eslint-disable-next-line sdl/no-insecure-url
    opening: "http://example.com",
    waitForLoad: true,
  });

  await TestUtils.waitForCondition(() => urlbarIcon(window) != "none");

  Assert.ok(
    BrowserTestUtils.isVisible(urlbarLabel(window)),
    "Showing Not Secure label"
  );

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_blob_secure() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://example.com",
    waitForLoad: true,
  });

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    let blob = new Blob(["<h2>hey!</h2>"], { type: "text/html" });
    content.document.location = content.URL.createObjectURL(blob);
  });

  Assert.ok(
    !BrowserTestUtils.isVisible(urlbarLabel(window)),
    "Not showing Not Secure label"
  );

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_notsecure_label_without_tracking() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    // eslint-disable-next-line sdl/no-insecure-url
    opening: "http://example.com",
    waitForLoad: true,
  });

  await TestUtils.waitForCondition(() => urlbarIcon(window) != "none");
  await toggleETP(tab);

  Assert.ok(
    BrowserTestUtils.isVisible(urlbarLabel(window)),
    "Showing Not Secure label"
  );

  await toggleETP(tab);
  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_drag_and_drop() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://example.com",
    waitForLoad: true,
  });

  info("Start DnD");
  let trustIcon = document.getElementById("trust-icon");
  let newtabButton = document.getElementById("tabs-newtab-button");
  await TestUtils.waitForCondition(() => BrowserTestUtils.isVisible(trustIcon));

  let newTabOpened = BrowserTestUtils.waitForNewTab(
    gBrowser,
    "https://example.com/",
    true
  );

  await EventUtils.synthesizePlainDragAndDrop({
    srcElement: trustIcon,
    destElement: newtabButton,
  });

  let tabByDnD = await newTabOpened;
  Assert.ok(tabByDnD, "DnD works from trust icon correctly");

  await BrowserTestUtils.removeTab(tabByDnD);
  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_update() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "urlclassifier.features.cryptomining.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.fingerprinting.blacklistHosts",
        "fingerprinting.example.com",
      ],
      [
        "urlclassifier.features.fingerprinting.annotate.blacklistHosts",
        "fingerprinting.example.com",
      ],
    ],
  });
  await UrlClassifierTestUtils.addBuiltInTestTrackers();
  await UrlClassifierTestUtils.addTestHostsFromPrefs();

  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TRACKING_PAGE,
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(window);

  let blockerSection = document.getElementById("trustpanel-blocker-section");
  let blockerHeader = document.getElementById(
    "trustpanel-blocker-section-header"
  );

  await TestUtils.waitForCondition(
    () =>
      // eslint-disable-next-line sdl/no-insecure-url
      "http://trackertest.org" in
        JSON.parse(gBrowser.selectedBrowser.getContentBlockingLog()) &&
      blockerHeader.textContent.length,
    "Waiting for the tracking iframe to be recorded and the count rendered"
  );
  Assert.equal(
    parseInt(blockerHeader.textContent, 10),
    0,
    "Detected but unblocked trackers (i.e. the tracking iframe) are not counted"
  );
  Assert.ok(
    blockerSection.hasAttribute("hidden"),
    "Blocker section is hidden while nothing has been blocked"
  );

  await SpecialPowers.spawn(tab.linkedBrowser, [], function () {
    content.postMessage("cryptomining", "*");
  });

  await TestUtils.waitForCondition(
    () => parseInt(blockerHeader.textContent, 10) == 1,
    "Updated to show new cryptominer blocked"
  );
  Assert.ok(
    !blockerSection.hasAttribute("hidden"),
    "Blocker section is shown once a tracker is blocked"
  );

  await SpecialPowers.spawn(tab.linkedBrowser, [], function () {
    content.postMessage("fingerprinting", "*");
  });

  await TestUtils.waitForCondition(
    () => parseInt(blockerHeader.textContent, 10) == 2,
    "Updated to show new fingerprinter blocked"
  );
  Assert.ok(
    !blockerSection.hasAttribute("hidden"),
    "Blocker section stays shown with multiple trackers blocked"
  );

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
  await UrlClassifierTestUtils.cleanupTestTrackers();
});

add_task(async function test_blocked_list_is_cumulative_across_same_site_nav() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "urlclassifier.features.cryptomining.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "cryptomining.example.com",
      ],
    ],
  });
  await UrlClassifierTestUtils.addTestHostsFromPrefs();

  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TRACKING_PAGE,
    waitForLoad: true,
  });

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.postMessage("cryptomining", "*");
  });

  await TestUtils.waitForCondition(
    () =>
      document
        .getElementById("trust-icon-container")
        .classList.contains("has-blocked-trackers"),
    "Waiting for the cryptominer to be blocked on the first page"
  );

  // Navigate within the same site and block another cryptominer.
  const loaded = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  BrowserTestUtils.startLoadingURIString(
    tab.linkedBrowser,
    TRACKING_PAGE + "?same-site"
  );
  await loaded;

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.postMessage("cryptomining", "*");
  });

  await TestUtils.waitForCondition(
    () =>
      document.getElementById("trust-icon-tracker-count-shortform")
        .textContent == "2",
    "Waiting for the cumulative count to reach 2"
  );

  const nextPage = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  BrowserTestUtils.startLoadingURIString(
    tab.linkedBrowser,
    TRACKING_PAGE + "?clean"
  );
  await nextPage;
  Assert.ok(
    !tab.linkedBrowser
      .getContentBlockingLog()
      .includes("cryptomining.example.com"),
    "The current document has no cryptominer of its own"
  );

  await UrlbarTestUtils.openTrustPanel(window);

  const blockerShown = BrowserTestUtils.waitForEvent(
    document.getElementById("trustpanel-blockerView"),
    "ViewShown"
  );
  document.getElementById("trustpanel-blocker-see-all").click();
  await blockerShown;

  const cryptominerButton = await TestUtils.waitForCondition(
    () =>
      document.querySelector(
        '#trustpanel-blocked [data-l10n-id="trustpanel-list-label-cryptominer"]'
      ),
    "Waiting for the cryptominer entry in the blocked list"
  );

  await TestUtils.waitForCondition(
    () => parseInt(cryptominerButton.textContent, 10) == 2,
    "The blocked list entry is cumulative across same-site navigations"
  );

  Assert.equal(
    parseInt(
      document.getElementById("trustpanel-blocker-section-header").textContent,
      10
    ),
    2,
    "The blocker section header matches the cumulative list count"
  );

  // The same cryptominer was blocked on both pages, so the details list must
  // show it once, with a count of the pages it appeared on.
  const detailsShown = BrowserTestUtils.waitForEvent(
    document.getElementById("trustpanel-blockerDetailsView"),
    "ViewShown"
  );
  cryptominerButton.click();
  await detailsShown;

  const items = document.querySelectorAll(
    "#trustpanel-blocker-items .protections-popup-list-item"
  );
  Assert.equal(
    items.length,
    1,
    "A tracker blocked on both pages is listed once"
  );
  const countLabel = items[0].querySelector(
    ".protections-popup-list-count-label"
  );
  Assert.ok(countLabel, "The deduplicated entry shows a count");
  Assert.deepEqual(
    JSON.parse(countLabel.getAttribute("data-l10n-args")),
    { count: 2 },
    "The count label reports the number of pages the tracker was blocked on"
  );

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
  await UrlClassifierTestUtils.cleanupTestTrackers();
});

add_task(async function test_blocked_list_not_cumulative_when_disabled() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.urlbar.trackerCount.enabled", false],
      [
        "urlclassifier.features.cryptomining.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "cryptomining.example.com",
      ],
    ],
  });
  await UrlClassifierTestUtils.addTestHostsFromPrefs();

  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TRACKING_PAGE,
    waitForLoad: true,
  });

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.postMessage("cryptomining", "*");
  });
  await TestUtils.waitForCondition(
    () =>
      tab.linkedBrowser
        .getContentBlockingLog()
        .includes("cryptomining.example.com"),
    "Waiting for the cryptominer to be blocked on the first page"
  );

  // Navigate within the same site and block the same cryptominer again.
  const loaded = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  BrowserTestUtils.startLoadingURIString(
    tab.linkedBrowser,
    TRACKING_PAGE + "?same-site"
  );
  await loaded;

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.postMessage("cryptomining", "*");
  });

  await TestUtils.waitForCondition(
    () =>
      tab.linkedBrowser
        .getContentBlockingLog()
        .includes("cryptomining.example.com"),
    "Waiting for the cryptominer to be blocked on the second page"
  );

  await UrlbarTestUtils.openTrustPanel(window);

  const blockerShown = BrowserTestUtils.waitForEvent(
    document.getElementById("trustpanel-blockerView"),
    "ViewShown"
  );
  document.getElementById("trustpanel-blocker-see-all").click();
  await blockerShown;

  const cryptominerButton = await TestUtils.waitForCondition(
    () =>
      document.querySelector(
        '#trustpanel-blocked [data-l10n-id="trustpanel-list-label-cryptominer"]'
      ),
    "Waiting for the cryptominer entry in the blocked list"
  );

  Assert.equal(
    parseInt(cryptominerButton.textContent, 10),
    1,
    "The blocked list is not cumulative across same-site navigations when the tracker count feature is disabled"
  );

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
  await UrlClassifierTestUtils.cleanupTestTrackers();
});

add_task(async function test_etld() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://www.example.com",
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(window);

  Assert.equal(
    window.document.getElementById("trustpanel-popup-host").value,
    "example.com",
    "Showing the eTLD+1"
  );

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_privacy_link() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://www.example.com",
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(window);

  let popupHidden = BrowserTestUtils.waitForEvent(
    window.document,
    "popuphidden"
  );

  let newTabPromise = BrowserTestUtils.waitForNewTab(
    gBrowser,
    "about:preferences#privacy",
    true
  );

  let privacyButton = window.document.getElementById("trustpanel-privacy-link");
  EventUtils.synthesizeMouseAtCenter(privacyButton, {}, window);
  let newTab = await newTabPromise;
  await popupHidden;

  await BrowserTestUtils.removeTab(newTab);
  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_about() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "about:config",
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(window);

  Assert.ok(
    window.document.getElementById("trustpanel-toggle").disabled,
    "Tracking protection toggle is disabled when not applicable"
  );

  Assert.ok(
    window.document.getElementById("trustpanel-clear-cookies-button").disabled,
    "Clear cookies button is disabled when not applicable"
  );

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_opened_glean_event_no_trackers_blocked() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://example.com",
    waitForLoad: true,
  });

  try {
    await Services.fog.testFlushAllChildren();
    Services.fog.testResetFOG();

    Assert.equal(
      Glean.trustpanel.opened.testGetValue(),
      null,
      "No opened event recorded yet"
    );

    await UrlbarTestUtils.openTrustPanel(window);

    await Services.fog.testFlushAllChildren();

    const events = Glean.trustpanel.opened.testGetValue();
    Assert.ok(
      Array.isArray(events) && events.length === 1,
      "The opened Glean event was recorded once after opening the panel"
    );
    Assert.equal(
      events[0].extra.trackers_blocked,
      "false",
      "trackers_blocked is false when no trackers were blocked"
    );

    await UrlbarTestUtils.closeTrustPanel(window);
  } finally {
    await BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_opened_glean_event_trackers_blocked() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "urlclassifier.features.cryptomining.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "cryptomining.example.com",
      ],
    ],
  });
  await UrlClassifierTestUtils.addTestHostsFromPrefs();

  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: TRACKING_PAGE,
    waitForLoad: true,
  });

  try {
    await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
      content.postMessage("cryptomining", "*");
    });

    await TestUtils.waitForCondition(
      () =>
        document
          .getElementById("trust-icon-container")
          .classList.contains("has-blocked-trackers"),
      "Waiting for has-blocked-trackers class on the trust icon container"
    );

    await Services.fog.testFlushAllChildren();
    Services.fog.testResetFOG();

    Assert.equal(
      Glean.trustpanel.opened.testGetValue(),
      null,
      "No opened event recorded yet"
    );

    await UrlbarTestUtils.openTrustPanel(window);

    await Services.fog.testFlushAllChildren();

    const events = Glean.trustpanel.opened.testGetValue();
    Assert.ok(
      Array.isArray(events) && events.length === 1,
      "The opened Glean event was recorded once after opening the panel"
    );
    Assert.equal(
      events[0].extra.trackers_blocked,
      "true",
      "trackers_blocked is true when a tracker was blocked on the page"
    );

    await UrlbarTestUtils.closeTrustPanel(window);
  } finally {
    await BrowserTestUtils.removeTab(tab);
    await SpecialPowers.popPrefEnv();
    await UrlClassifierTestUtils.cleanupTestTrackers();
  }
});

add_task(async function insecure_and_etp_disabled_test() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    // eslint-disable-next-line sdl/no-insecure-url
    opening: "http://example.com",
    waitForLoad: true,
  });

  await toggleETP(tab);
  Assert.equal(urlbarIcon(window), INSECURE_ICON, "Showing url insecure icon");

  await toggleETP(tab);
  await BrowserTestUtils.removeTab(tab);
});

add_task(async function clear_cookie_hidden_on_extension_page() {
  const extension = ExtensionTestUtils.loadExtension({
    files: { "page.html": "<!DOCTYPE html>" },
  });
  await extension.startup();
  try {
    const url = extension.extension.baseURI.resolve("page.html");
    await BrowserTestUtils.withNewTab(url, async () => {
      await UrlbarTestUtils.openTrustPanel(window);
      Assert.ok(
        BrowserTestUtils.isHidden(
          document.getElementById("trustpanel-clear-cookies-footer")
        ),
        "Extension data cannot be cleared from the site panel"
      );
      await UrlbarTestUtils.closeTrustPanel(window);
    });
  } finally {
    await extension.unload();
  }
});

add_task(async function clear_cookie_hidden_in_private_browsing() {
  const privateWin = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
  });

  await BrowserTestUtils.openNewForegroundTab({
    gBrowser: privateWin.gBrowser,
    opening: TEST_ORIGIN,
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(privateWin);

  Assert.ok(
    BrowserTestUtils.isHidden(
      privateWin.document.getElementById("trustpanel-clear-cookies-footer")
    ),
    "Clear cookies footer is hidden in private browsing"
  );

  await BrowserTestUtils.closeWindow(privateWin);
});

add_task(async function test_close_on_tab_switch() {
  const tab1 = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    TEST_ORIGIN,
    true
  );
  const tab2 = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.org",
    true
  );

  const scenarios = [
    {
      initialTab: tab1,
      key: "VK_PAGE_DOWN",
      modifiers: { ctrlKey: true },
      desc: "Ctrl+PageDown",
    },
    {
      initialTab: tab2,
      key: "VK_PAGE_UP",
      modifiers: { ctrlKey: true },
      desc: "Ctrl+PageUp",
    },
  ];

  const popup = document.getElementById("trustpanel-popup");
  for (const scenario of scenarios) {
    gBrowser.selectedTab = scenario.initialTab;
    await UrlbarTestUtils.openTrustPanel(window);
    Assert.equal(
      popup.state,
      "open",
      `Trust Panel is open before ${scenario.desc}`
    );

    let popupHidden = BrowserTestUtils.waitForEvent(popup, "popuphidden");
    EventUtils.synthesizeKey(scenario.key, scenario.modifiers);
    await popupHidden;

    Assert.equal(
      popup.state,
      "closed",
      `Trust Panel closed after ${scenario.desc}`
    );
  }

  BrowserTestUtils.removeTab(tab2);
  BrowserTestUtils.removeTab(tab1);
});

add_task(async function test_same_url_tab_switch() {
  await BrowserTestUtils.withNewTab(TEST_ORIGIN, async () => {
    const originalTab = gBrowser.selectedTab;
    const tab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      TEST_ORIGIN
    );
    try {
      await UrlbarTestUtils.openTrustPanel(window);
      const popup = document.getElementById("trustpanel-popup");
      const hidden = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
      await BrowserTestUtils.switchTab(gBrowser, originalTab);
      await hidden;
      Assert.equal(
        popup.state,
        "closed",
        "The panel belongs to the original tab"
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  });
});

add_task(async function test_same_url_reload() {
  await BrowserTestUtils.withNewTab(TEST_ORIGIN, async browser => {
    const opening = gTrustPanelHandler.showPopup();
    const popup = document.getElementById("trustpanel-popup");
    const loaded = BrowserTestUtils.browserLoaded(browser);
    gBrowser.reloadTab(gBrowser.selectedTab);
    await Promise.all([opening, loaded]);
    Assert.equal(popup.state, "closed", "Reload cancels a pending open");

    for (const reload of [
      () => BrowserCommands.reload(),
      () => browser.reload(),
    ]) {
      await UrlbarTestUtils.openTrustPanel(window);
      const hidden = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
      const reloaded = BrowserTestUtils.browserLoaded(browser);
      reload();
      await Promise.all([hidden, reloaded]);
      Assert.equal(popup.state, "closed", "Reload closes the panel");
    }
  });
});

add_task(async function test_closes_on_navigation() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: "https://example.com",
    waitForLoad: true,
  });
  const popup = document.getElementById("trustpanel-popup");

  await UrlbarTestUtils.openTrustPanel(window);
  Assert.equal(popup.state, "open", "Trust Panel is open");

  info("Navigate from the content page, without touching the panel");
  let popupHidden = BrowserTestUtils.waitForEvent(popup, "popuphidden");
  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.location = "https://example.org/";
  });
  await popupHidden;

  Assert.equal(
    popup.state,
    "closed",
    "Trust Panel closed for the new document"
  );

  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_blocked_tracking_cookie_origin() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "network.cookie.cookieBehavior",
        Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER,
      ],
    ],
  });
  await UrlClassifierTestUtils.addTestTrackers();

  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: COOKIE_PAGE,
    waitForLoad: true,
  });

  await UrlbarTestUtils.openTrustPanel(window);

  let blockerShown = BrowserTestUtils.waitForEvent(
    document.getElementById("trustpanel-blockerView"),
    "ViewShown"
  );
  document.getElementById("trustpanel-blocker-see-all").click();
  await blockerShown;

  const COOKIE_BUTTON =
    '#trustpanel-blocked [data-l10n-id="trustpanel-list-label-tracking-cookies"]';
  await BrowserTestUtils.waitForMutationCondition(
    document.getElementById("trustpanel-blocked"),
    { childList: true, subtree: true },
    () => document.querySelector(COOKIE_BUTTON),
    "waiting for the blocked cookies entry"
  );

  let detailsView = document.getElementById("trustpanel-blockerDetailsView");
  let detailsShown = BrowserTestUtils.waitForEvent(detailsView, "ViewShown");
  document.querySelector(COOKIE_BUTTON).click();
  await detailsShown;

  const hosts = detailsView.querySelectorAll(
    "#trustpanel-blocker-items .protections-popup-list-host-label"
  );
  Assert.ok(
    // eslint-disable-next-line sdl/no-insecure-url
    Array.from(hosts).some(host => host.value == "http://trackertest.org"),
    "The blocked cookie list includes the tracker from the embedded frame"
  );

  await UrlClassifierTestUtils.cleanupTestTrackers();
  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});
