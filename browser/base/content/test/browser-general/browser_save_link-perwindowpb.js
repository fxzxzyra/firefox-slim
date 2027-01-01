/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/toolkit/content/tests/browser/common/mockTransfer.js",
  this
);

async function saveLink(isPrivate) {
  const win = await BrowserTestUtils.openNewBrowserWindow({
    private: isPrivate,
  });
  const browser = win.gBrowser.selectedBrowser;
  const menu = win.document.getElementById("contentAreaContextMenu");
  const dir = createTemporarySaveDirectory();
  const file = dir.clone();
  const picker = SpecialPowers.MockFilePicker;
  picker.init();
  try {
    const url =
      "http://mochi.test:8888/browser/browser/base/content/test/browser-general/bug792517-2.html";
    const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
    BrowserTestUtils.startLoadingURIString(browser, url);
    await loaded;
    await promiseWaitForFocus(win);

    const shown = promisePopupShown(menu);
    await BrowserTestUtils.synthesizeMouseAtCenter(
      "#fff",
      { type: "contextmenu", button: 2 },
      browser
    );
    await shown;

    picker.showCallback = fp => {
      file.append(fp.defaultString);
      picker.setFiles([file]);
    };
    const transfer = new Promise(resolve => {
      mockTransferCallback = resolve;
    });
    const hidden = promisePopupHidden(menu);
    win.document.getElementById("context-savelink").doCommand();
    menu.hidePopup();
    await hidden;
    Assert.ok(await transfer, "Link download succeeded");
    return await IOUtils.readUTF8(file.path);
  } finally {
    mockTransferCallback = null;
    picker.cleanup();
    dir.remove(true);
    await BrowserTestUtils.closeWindow(win);
  }
}

add_task(async function test_save_link_cookie_isolation() {
  mockTransferRegisterer.register();
  registerCleanupFunction(() => {
    mockTransferRegisterer.unregister();
    Services.cookies.remove(
      "mochi.test",
      "saveLinkPrivate",
      "/browser/browser/base/content/test/browser-general/bug792517.sjs",
      {}
    );
  });

  Assert.equal(await saveLink(false), "cookie-not-present");
  Assert.equal(await saveLink(true), "cookie-not-present");
  Assert.equal(await saveLink(false), "cookie-present");
});
