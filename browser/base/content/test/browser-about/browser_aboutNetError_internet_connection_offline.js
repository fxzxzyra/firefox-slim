/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function retryPage(browser) {
  await SpecialPowers.spawn(browser, [], () => {
    const card =
      content.document.querySelector("net-error-card").wrappedJSObject;
    const button = card.tryAgainButton;
    button.click();
    Assert.ok(button.disabled, "A pending retry cannot be submitted again");
  });
}

async function checkOfflineRetry({ offline, connectivity }) {
  const { io } = Services;
  const wasOffline = io.offline;
  const hadConnectivity = io.connectivity;
  await SpecialPowers.pushPrefEnv({
    set: [["browser.netError.searchCTA.enabled", false]],
  });
  let tab;
  try {
    io.offline = offline;
    io.setConnectivityForTesting(connectivity);
    tab = await openErrorPage("https://does-not-exist.test/");
    const browser = tab.linkedBrowser;
    await checkNetErrorPage(browser, offline ? "netOffline" : "dnsNotFound");
    const reloaded = BrowserTestUtils.waitForErrorPage(browser);
    await retryPage(browser);
    await reloaded;
    Assert.ok(!io.offline, "Retry leaves Work Offline mode");
    Assert.equal(
      io.connectivity,
      connectivity,
      "Retry preserves the system connectivity state"
    );
    await checkNetErrorPage(browser, "dnsNotFound");
  } finally {
    if (tab) {
      BrowserTestUtils.removeTab(tab);
    }
    io.setConnectivityForTesting(hadConnectivity);
    io.offline = wasOffline;
    await SpecialPowers.popPrefEnv();
  }
}

add_task(async function test_offline_mode() {
  await checkOfflineRetry({ offline: true, connectivity: true });
});

add_task(async function test_internet_connection_offline() {
  await checkOfflineRetry({ offline: false, connectivity: false });
});

/* Ensure that clicking the button in the Offline mode neterror page makes the browser go online. See bug 435325. */

add_task(async function test_retryRestoresOnlinePage() {
  // Go offline and disable caching, then try to load the test URL.
  const wasOffline = Services.io.offline;

  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.cache.disk.enable", false],
      ["browser.cache.memory.enable", false],
    ],
  });

  try {
    Services.io.offline = true;
    await BrowserTestUtils.withNewTab("about:blank", async function (browser) {
      const netErrorLoaded = BrowserTestUtils.waitForErrorPage(browser);

      const url = "https://example.com/";
      BrowserTestUtils.startLoadingURIString(browser, url);
      await netErrorLoaded;

      const loaded = BrowserTestUtils.browserLoaded(browser, { wantLoad: url });
      const changeObserved = TestUtils.topicObserved(
        "network:offline-status-changed"
      );

      await checkNetErrorPage(browser, "netOffline");
      await retryPage(browser);
      await Promise.all([changeObserved, loaded]);
      ok(
        !Services.io.offline,
        "After clicking the 'Try Again' button, we're back online."
      );
    });
  } finally {
    Services.io.offline = wasOffline;
    await SpecialPowers.popPrefEnv();
  }
});
