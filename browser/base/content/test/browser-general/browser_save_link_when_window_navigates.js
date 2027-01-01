/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/toolkit/content/tests/browser/common/mockTransfer.js",
  this
);

add_task(async function test_save_after_frame_removal() {
  const picker = SpecialPowers.MockFilePicker;
  picker.init();
  mockTransferRegisterer.register();
  registerCleanupFunction(() => {
    mockTransferRegisterer.unregister();
    picker.cleanup();
  });

  await pushPrefs(
    ["browser.download.always_ask_before_handling_new_types", false],
    ["browser.download.useDownloadDir", false],
    ["browser.download.folderList", 2]
  );

  for (const savePerSite of [true, false]) {
    const dir = createTemporarySaveDirectory();
    const file = dir.clone();
    const win = await BrowserTestUtils.openNewBrowserWindow();
    try {
      await pushPrefs(
        ["browser.download.lastDir.savePerSite", savePerSite],
        ["browser.download.dir", dir.path]
      );
      const browser = win.gBrowser.selectedBrowser;
      let removed = false;
      picker.showCallback = async fp => {
        await SpecialPowers.spawn(browser, [], () => {
          content.document.querySelector("iframe").remove();
        });
        removed = true;
        file.append(fp.defaultString);
        picker.setFiles([file]);
      };
      const transfer = new Promise(resolve => {
        mockTransferCallback = resolve;
      });
      BrowserTestUtils.startLoadingURIString(
        browser,
        "http://mochi.test:8888/browser/browser/base/content/test/browser-general/navigating_window_with_download.html"
      );
      Assert.ok(await transfer, "Download succeeded after removing the frame");
      Assert.ok(
        removed,
        "The initiating frame was removed during file selection"
      );
      Assert.greater(file.fileSize, 0, "The downloaded file contains data");
    } finally {
      mockTransferCallback = null;
      picker.showCallback = null;
      await BrowserTestUtils.closeWindow(win);
      await popPrefs();
      dir.remove(true);
    }
  }
});
