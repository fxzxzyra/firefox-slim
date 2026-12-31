/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function checkOfflineRetry(useCard, { offline, connectivity }) {
  const { io } = Services;
  const wasOffline = io.offline;
  const hadConnectivity = io.connectivity;
  await SpecialPowers.pushPrefEnv({
    set: [
      ["security.certerrors.felt-privacy-v1", useCard],
      ["browser.netError.searchCTA.enabled", false],
    ],
  });
  let tab;
  try {
    io.offline = offline;
    io.setConnectivityForTesting(connectivity);
    tab = await openErrorPage("https://does-not-exist.test/");
    const browser = tab.linkedBrowser;
    await checkNetErrorPage(browser, offline ? "netOffline" : "dnsNotFound", {
      useCard,
    });
    const reloaded = BrowserTestUtils.waitForErrorPage(browser);
    await SpecialPowers.spawn(browser, [], () => {
      const doc = content.document;
      const card = doc.querySelector("net-error-card")?.wrappedJSObject;
      const button = card
        ? card.tryAgainButton
        : doc.getElementById("neterrorTryAgainButton");
      button.click();
      Assert.ok(button.disabled, "A pending retry cannot be submitted again");
    });
    await reloaded;
    Assert.ok(!io.offline, "Retry leaves Work Offline mode");
    Assert.equal(
      io.connectivity,
      connectivity,
      "Retry preserves the system connectivity state"
    );
    await checkNetErrorPage(browser, "dnsNotFound", { useCard });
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
  for (const useCard of [false, true]) {
    await checkOfflineRetry(useCard, { offline: true, connectivity: true });
  }
});

add_task(async function test_internet_connection_offline() {
  for (const useCard of [false, true]) {
    await checkOfflineRetry(useCard, { offline: false, connectivity: false });
  }
});
