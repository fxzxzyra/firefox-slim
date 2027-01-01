ChromeUtils.defineESModuleGetters(this, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

registerCleanupFunction(() => PlacesUtils.history.clear());

async function waitForPageInfo(url, expectedImage) {
  let pageInfo;
  await TestUtils.waitForCondition(async () => {
    pageInfo = await PlacesUtils.history.fetch(url, { includeMeta: true });
    return pageInfo?.previewImageURL?.href == expectedImage;
  }, "Wait for the expected preview image in history");
  return pageInfo;
}
