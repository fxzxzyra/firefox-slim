/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

ChromeUtils.defineESModuleGetters(this, {
  PlacesTestUtils: "resource://testing-common/PlacesTestUtils.sys.mjs",
});

let win;

registerCleanupFunction(async function () {
  await task_resetState();
  await PlacesUtils.history.clear();
});

async function testClearingDownloads(clearCallback) {
  const DOWNLOAD_DATA = [
    httpUrl("file1.txt"),
    httpUrl("file2.txt"),
    httpUrl("file3.txt"),
  ];

  const listbox = win.document.getElementById("downloadsListBox");
  await simulateDropAndCheck(win, listbox, DOWNLOAD_DATA);
  await TestUtils.waitForCondition(
    () => listbox.childElementCount === DOWNLOAD_DATA.length,
    "All dropped downloads appear in the list"
  );

  const removed = [];
  const promiseNotification = PlacesTestUtils.waitForNotification(
    "page-removed",
    events => {
      removed.push(...events.filter(event => DOWNLOAD_DATA.includes(event.url)));
      return removed.length >= DOWNLOAD_DATA.length;
    }
  );

  await clearCallback(listbox);
  await promiseNotification;
  await TestUtils.waitForCondition(
    () => !listbox.childElementCount,
    "Clearing downloads empties the list"
  );

  Assert.deepEqual(
    removed.map(event => event.url).sort(),
    DOWNLOAD_DATA.sort(),
    "Each downloaded URL is removed once"
  );
  Assert.ok(
    removed.every(event => event.isRemovedFromStore),
    "Clearing the list removes the download pages from history"
  );
}

add_setup(async function () {
  // Ensure that state is reset in case previous tests didn't finish.
  await task_resetState();

  await setDownloadDir();

  startServer();

  win = await openDownloadsPage();
});

add_task(async function test_clear_downloads_context_menu() {
  await testClearingDownloads(async listbox => {
    // Select one of the downloads.
    listbox.itemChildren[0].click();

    let contextMenu = win.document.getElementById("downloadsContextMenu");

    let popupShownPromise = BrowserTestUtils.waitForEvent(
      contextMenu,
      "popupshown"
    );
    EventUtils.synthesizeMouseAtCenter(
      listbox.itemChildren[0],
      { type: "contextmenu", button: 2 },
      win
    );
    await popupShownPromise;

    // Find the clear context item.
    let clearDownloadsButton = [...contextMenu.children].find(
      child => child.command == "downloadsCmd_clearDownloads"
    );
    contextMenu.activateItem(clearDownloadsButton);
  });
});

add_task(async function test_clear_downloads_toolbar() {
  const button = win.document.getElementById("clearDownloadsButton");
  Assert.ok(button.disabled, "Clear downloads is disabled for an empty list");
  await testClearingDownloads(async () => {
    Assert.ok(
      !button.disabled,
      "Finished downloads enable the toolbar command"
    );
    EventUtils.synthesizeMouseAtCenter(button, {}, win);
  });
  Assert.ok(button.disabled, "Clearing the list disables the toolbar command");
});
