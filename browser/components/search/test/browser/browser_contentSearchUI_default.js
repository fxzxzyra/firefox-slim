/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const TEST_ENGINE_NAME = "searchSuggestionEngine";
let defaultEngine;
let addedEngine;

add_setup(async function () {
  defaultEngine = await SearchService.getDefault();

  await SearchTestUtils.installSearchExtension({ name: TEST_ENGINE_NAME });
  addedEngine = SearchService.getEngineByName(TEST_ENGINE_NAME);

  registerCleanupFunction(async () => {
    await SearchService.setDefault(
      defaultEngine,
      SearchService.CHANGE_REASON.UNKNOWN
    );
  });
});

async function ensureIcon(tab, expectedIcon) {
  await SpecialPowers.spawn(tab.linkedBrowser, [expectedIcon], async icon => {
    const style = content.getComputedStyle(content.document.body);
    const isBlob = icon.startsWith("blob:") || icon.startsWith("data:");
    const url = await ContentTaskUtils.waitForCondition(() => {
      const value = style.getPropertyValue("--content-search-engine-icon");
      if (isBlob ? value.startsWith("url(blob:") : value == `url(${icon})`) {
        return value.slice(4, -1);
      }
      return null;
    }, "Waiting for the private search icon to update");

    // Blob URLs belong to the content document that created them.
    const image = new content.Image();
    image.src = url;
    await image.decode();
    Assert.ok(image.naturalWidth > 0, "The selected search icon is usable");
  });
}

async function checkPrivateSearchIcon(win) {
  const tab = win.gBrowser.selectedTab;
  const engineIcon = await defaultEngine.getIconURL();
  await ensureIcon(
    tab,
    engineIcon || "chrome://browser/skin/search-engine-placeholder.png"
  );

  await SearchService.setDefault(
    addedEngine,
    SearchService.CHANGE_REASON.UNKNOWN
  );

  // We only show the engine's own icon for config engines, otherwise show
  // a default. xref https://bugzilla.mozilla.org/show_bug.cgi?id=1449338#c19
  await ensureIcon(tab, "chrome://global/skin/icons/search-glass.svg");

  await SearchService.setDefault(
    defaultEngine,
    SearchService.CHANGE_REASON.UNKNOWN
  );
}

add_task(async function test_content_search_attributes_in_private_window() {
  const win = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
    waitForTabURL: "about:privatebrowsing",
  });
  try {
    await checkPrivateSearchIcon(win);
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function test_content_search_permanent_private_browsing() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.privatebrowsing.autostart", true]],
  });
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser: win.gBrowser, url: "about:privatebrowsing" },
      () => checkPrivateSearchIcon(win)
    );
  } finally {
    await BrowserTestUtils.closeWindow(win);
    await SpecialPowers.popPrefEnv();
  }
});
