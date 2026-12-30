/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function testOpenPrivateWindowFromFileMenu() {
  const win = await BrowserTestUtils.openNewBrowserWindow({ private: false });
  try {
    const item = win.document.getElementById("menu_newPrivateWindow");
    Assert.ok(!item.hidden && !item.disabled, "Private browsing is available");
    const opened = BrowserTestUtils.waitForNewWindow();
    item.doCommand();
    const privateWin = await opened;
    try {
      Assert.ok(
        PrivateBrowsingUtils.isWindowPrivate(privateWin),
        "The menu opens a private window"
      );
      Assert.ok(
        !PrivateBrowsingUtils.isWindowPrivate(win),
        "The original window remains non-private"
      );
      const privateItem = privateWin.document.getElementById(
        "menu_newPrivateWindow"
      );
      Assert.ok(
        !privateItem.hidden && !privateItem.disabled,
        "Another private window can be opened"
      );
    } finally {
      await BrowserTestUtils.closeWindow(privateWin);
    }
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
