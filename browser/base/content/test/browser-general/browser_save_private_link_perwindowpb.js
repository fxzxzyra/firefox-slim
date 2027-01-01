/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function promiseNoCacheEntry(url) {
  return new Promise(resolve => {
    const storage = Services.cache2.diskCacheStorage(
      Services.loadContextInfo.default
    );
    storage.asyncVisitStorage(
      {
        onCacheStorageInfo() {},
        onCacheEntryInfo(uri) {
          isnot(
            uri.asciiSpec,
            url,
            "Private image must not appear in the disk cache"
          );
        },
        onCacheEntryVisitCompleted() {
          resolve();
        },
      },
      true
    );
  });
}

add_task(async function () {
  let testURI =
    "http://mochi.test:8888/browser/browser/base/content/test/browser-general/bug792517.html";
  let privateWindow = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
  });
  registerCleanupFunction(() => BrowserTestUtils.closeWindow(privateWindow));
  let tab = await BrowserTestUtils.openNewForegroundTab(
    privateWindow.gBrowser,
    testURI
  );

  let contextMenu = privateWindow.document.getElementById(
    "contentAreaContextMenu"
  );
  let popupShown = BrowserTestUtils.waitForEvent(contextMenu, "popupshown");
  let popupHidden = BrowserTestUtils.waitForEvent(contextMenu, "popuphidden");
  await BrowserTestUtils.synthesizeMouseAtCenter(
    "#img",
    {
      type: "contextmenu",
      button: 2,
    },
    tab.linkedBrowser
  );
  await popupShown;

  Services.cache2.clear();

  const dir = createTemporarySaveDirectory();
  const file = dir.clone();
  const picker = SpecialPowers.MockFilePicker;
  picker.init();
  mockTransferRegisterer.register();
  registerCleanupFunction(() => {
    mockTransferCallback = null;
    mockTransferRegisterer.unregister();
    picker.cleanup();
    dir.remove(true);
  });
  picker.showCallback = fp => {
    file.append(fp.defaultString);
    picker.setFiles([file]);
  };
  const transfer = new Promise(resolve => {
    mockTransferCallback = resolve;
  });
  privateWindow.document.getElementById("context-saveimage").doCommand();
  contextMenu.hidePopup();
  await popupHidden;

  Assert.ok(await transfer, "Private image transfer succeeded");
  Assert.greater(file.fileSize, 0, "The saved image contains data");
  await promiseNoCacheEntry(new URL("moz.png", testURI).href);
});

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/toolkit/content/tests/browser/common/mockTransfer.js",
  this
);
