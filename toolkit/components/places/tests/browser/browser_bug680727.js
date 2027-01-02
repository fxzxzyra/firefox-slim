/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/* Ensure that clicking the button in the Offline mode neterror page updates
   global history. See bug 680727. */
add_task(async function testOfflineRetryHistory() {
  const url = "https://example.com/?retry=" + crypto.randomUUID();
  const wasOffline = Services.io.offline;
  try {
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      Services.io.offline = true;
      const failed = BrowserTestUtils.waitForErrorPage(browser);
      BrowserTestUtils.startLoadingURIString(browser, url);
      await failed;
      await SpecialPowers.spawn(browser, [url], expected => {
        const uri = new URL(content.document.documentURI);
        Assert.equal(uri.searchParams.get("e"), "netOffline");
        Assert.equal(
          content.location.href,
          expected,
          "The original address is preserved"
        );
      });

      await PlacesTestUtils.promiseAsyncUpdates();
      Assert.ok(
        !(await PlacesUtils.history.hasVisits(url)),
        "A failed load has no visit"
      );

      Services.io.offline = false;
      const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
      await SpecialPowers.spawn(browser, [], async () => {
        const card =
          content.document.querySelector("net-error-card").wrappedJSObject;
        await card.getUpdateComplete();
        Assert.ok(ContentTaskUtils.isVisible(card.tryAgainButton));
        card.tryAgainButton.click();
      });
      await loaded;
      await SpecialPowers.spawn(browser, [url], expected => {
        Assert.equal(
          content.document.documentURI,
          expected,
          "Retry loads the original document"
        );
      });

      await PlacesTestUtils.promiseAsyncUpdates();
      Assert.ok(
        await PlacesUtils.history.hasVisits(url),
        "Retry records the visited address"
      );
    });
  } finally {
    Services.io.offline = wasOffline;
    await PlacesUtils.history.remove(url);
  }
});
