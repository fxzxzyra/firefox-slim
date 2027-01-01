const pageUrl =
  "data:text/html;charset=utf-8,%3C%21DOCTYPE%20html%3E%3Chtml%3E%3Chead%3E%3Ctitle%3ETest%20Page%3C%2Ftitle%3E%3C%2Fhead%3E%3C%2Fhtml%3E";
const downloadUrl =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.com/browser/browser/base/content/test/browser-general/unknownContentType_file.pif";

add_task(async function askBeforeDownloading() {
  await pushPrefs([
    "browser.download.always_ask_before_handling_new_types",
    true,
  ]);

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: pageUrl },
    async browser => {
      is(gBrowser.contentTitle, "Test Page", "The source page loaded");
      const dialog = BrowserTestUtils.domWindowOpenedAndLoaded(
        null,
        win =>
          win.document.documentURI ==
          "chrome://mozapps/content/downloads/unknownContentType.xhtml"
      );
      BrowserTestUtils.startLoadingURIString(browser, downloadUrl);
      const win = await dialog;
      is(
        gBrowser.contentTitle,
        "Test Page",
        "Prompting preserves the page title"
      );
      await promiseWindowClosed(win);
      await promiseWaitForFocus(window);
    }
  );
});

add_task(async function downloadAutomatically() {
  const { Downloads } = ChromeUtils.importESModule(
    "resource://gre/modules/Downloads.sys.mjs"
  );
  const list = await Downloads.getList(Downloads.PUBLIC);
  const dir = createTemporarySaveDirectory();
  const inDirectory = download =>
    PathUtils.parent(download.target.path) == dir.path;
  registerCleanupFunction(async () => {
    for (const download of (await list.getAll()).filter(inDirectory)) {
      await list.remove(download);
      await download.finalize(true);
    }
    dir.remove(true);
  });
  await pushPrefs(
    ["browser.download.always_ask_before_handling_new_types", false],
    ["browser.download.useDownloadDir", true],
    ["browser.download.folderList", 2],
    ["browser.download.dir", dir.path],
    ["browser.download.alwaysOpenPanel", true]
  );

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: pageUrl },
    async browser => {
      is(gBrowser.contentTitle, "Test Page", "The source page loaded");
      const shown = BrowserTestUtils.waitForPopupEvent(
        DownloadsPanel.panel,
        "shown"
      );
      BrowserTestUtils.startLoadingURIString(browser, downloadUrl);
      await shown;
      is(
        gBrowser.contentTitle,
        "Test Page",
        "Downloading preserves the page title"
      );
      const hidden = BrowserTestUtils.waitForPopupEvent(
        DownloadsPanel.panel,
        "hidden"
      );
      DownloadsPanel.hidePanel();
      await hidden;

      const download = (await list.getAll()).find(inDirectory);
      Assert.ok(download, "A download targets the selected directory");
      is(
        download.source.url,
        downloadUrl,
        "The panel opened for the requested file"
      );
      await TestUtils.waitForCondition(() => download.stopped);
      ok(download.succeeded, "The file was saved without prompting");
    }
  );
});
