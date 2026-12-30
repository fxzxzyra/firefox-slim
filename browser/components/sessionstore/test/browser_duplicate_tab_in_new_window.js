ChromeUtils.defineESModuleGetters(this, {
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
});

add_task(async function () {
  await BrowserTestUtils.withNewTab(
    "https://example.com",
    async function (aBrowser) {
      BrowserTestUtils.startLoadingURIString(aBrowser, "https://example.org");
      await BrowserTestUtils.browserLoaded(aBrowser);

      // Moving a loaded tab does not require a new page load.
      let windowOpened = BrowserTestUtils.waitForNewWindow();
      gBrowser.replaceTabWithWindow(gBrowser.getTabForBrowser(aBrowser));
      let newWindow = await windowOpened;
      is(newWindow.gBrowser.currentURI.spec, "https://example.org/");
      let newTab = SessionStore.duplicateTab(
        newWindow,
        newWindow.gBrowser.selectedTab
      );

      await BrowserTestUtils.browserLoaded(newTab.linkedBrowser);

      await SpecialPowers.spawn(
        newTab.linkedBrowser,
        ["https://example.org"],
        async ORIGIN => {
          is(content.window.origin, ORIGIN);
        }
      );

      await BrowserTestUtils.closeWindow(newWindow);
    }
  );
});
