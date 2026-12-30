ChromeUtils.defineESModuleGetters(this, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

registerCleanupFunction(() => PlacesUtils.history.clear());

async function collectPageInfo(url, { backgroundTab = false } = {}) {
  return BrowserTestUtils.withNewTab({ gBrowser, url }, async () => {
    // Keep the metadata page in the foreground so its timers are not throttled.
    const extraTab =
      backgroundTab && BrowserTestUtils.addTab(gBrowser, "about:blank");
    try {
      let pageInfo;
      await TestUtils.waitForCondition(async () => {
        pageInfo = await PlacesUtils.history.fetch(url, { includeMeta: true });
        return pageInfo?.description && pageInfo.previewImageURL;
      });
      return pageInfo;
    } finally {
      if (extraTab) {
        BrowserTestUtils.removeTab(extraTab);
      }
    }
  });
}
