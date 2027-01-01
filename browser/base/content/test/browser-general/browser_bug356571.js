// Bug 356571 - loadOneOrMoreURIs gives up if one of the URLs has an unknown protocol

add_task(async function testUnknownProtocolDoesNotInterruptLoading() {
  const page =
    "https://example.com/browser/browser/base/content/test/browser-general/dummy_page.html";
  const urls = [page + "?first", page + "?second"];
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    const originalTab = win.gBrowser.selectedTab;
    win.loadOneOrMoreURIs(
      ["moz-test-unknown://example.com/", ...urls].join("|")
    );

    const tabs = win.gBrowser.tabs;
    Assert.equal(tabs.length, 3, "Each address has its own tab");
    Assert.equal(
      tabs[0],
      originalTab,
      "The first address reuses the initial tab"
    );
    const loaded = await Promise.all(
      urls.map((_, index) =>
        BrowserTestUtils.browserLoaded(tabs[index + 1].linkedBrowser)
      )
    );
    Assert.deepEqual(loaded, urls, "The remaining pages load in tab order");
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
