/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/* Ensure that clicking the button in the Offline mode neterror page makes the browser go online. See bug 435325. */

async function checkSwitchPageToOnlineMode(useFelt) {
  // Go offline and disable caching, then try to load the test URL.
  const wasOffline = Services.io.offline;

  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.cache.disk.enable", false],
      ["browser.cache.memory.enable", false],
      ["security.certerrors.felt-privacy-v1", useFelt],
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

      // Click on the 'Try again' button.
      await SpecialPowers.spawn(browser, [useFelt], async function (use_felt) {
        ok(
          content.document.documentURI.startsWith(
            "about:neterror?e=netOffline"
          ),
          "Should be showing error page"
        );
        const button = use_felt
          ? content.document.querySelector("net-error-card").wrappedJSObject
              .tryAgainButton
          : content.document.querySelector(
              "#netErrorButtonContainer > .try-again"
            );
        button.click();
      });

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
}

add_task(async function runCheckSwitchPageToOnlineMode() {
  for (const useFelt of [true, false]) {
    await checkSwitchPageToOnlineMode(useFelt);
  }
});
