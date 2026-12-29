/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { TabStateFlusher } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs"
);

async function navigate(browser, url) {
  const stopped = BrowserTestUtils.browserStopped(browser, url);
  BrowserTestUtils.startLoadingURIString(browser, url);
  await stopped;
  await TabStateFlusher.flush(browser);
}

add_task(async function test_initial_blank_pages() {
  for (const url of ["about:blank", "about:newtab"]) {
    await BrowserTestUtils.withNewTab(
      { gBrowser, url, waitForStateStop: url === "about:newtab" },
      async browser => {
        await navigate(browser, "https://example.com/");
        const tab = gBrowser.getTabForBrowser(browser);
        const { entries } = JSON.parse(SessionStore.getTabState(tab));
        Assert.deepEqual(
          entries.map(entry => entry.url),
          ["https://example.com/"],
          `The first navigation replaces ${url}`
        );
        Assert.ok(!browser.canGoBack, `Back cannot reopen ${url}`);
      }
    );
  }
});

add_task(async function test_newtab_with_existing_history() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "https://example.org/" },
    async browser => {
      await navigate(browser, "about:newtab");
      await navigate(browser, "https://example.com/");

      const tab = gBrowser.getTabForBrowser(browser);
      const { entries } = JSON.parse(SessionStore.getTabState(tab));
      Assert.equal(entries.length, 3, "An explicit visit remains in history");
      Assert.equal(entries[0].url, "https://example.org/");
      Assert.equal(entries[1].originalURI ?? entries[1].url, "about:newtab");
      Assert.equal(entries[2].url, "https://example.com/");
      Assert.ok(
        browser.canGoBack,
        "Back is available after the explicit visit"
      );
    }
  );
});
