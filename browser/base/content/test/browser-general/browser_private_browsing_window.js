/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function testOpenBrowserWindow() {
  for (const permanent of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["browser.privatebrowsing.autostart", permanent]],
    });
    try {
      for (const options of [
        undefined,
        { private: true },
        { private: false },
      ]) {
        const checkMenus = permanent ? !options : !!options;
        const opened = checkMenus && BrowserTestUtils.waitForNewWindow();
        const win = OpenBrowserWindow(options);
        try {
          Assert.equal(
            PrivateBrowsingUtils.isWindowPrivate(win),
            permanent || !!options?.private,
            `Permanent mode ${permanent}, requested private ${options?.private}`
          );
          if (checkMenus) {
            await Promise.all([
              opened,
              BrowserTestUtils.firstBrowserLoaded(win),
            ]);
            await checkWindowMenus(win, !permanent);
            Assert.equal(
              win.gBrowser.currentURI.spec,
              options?.private ? "about:privatebrowsing" : "about:blank"
            );
          }
        } finally {
          await BrowserTestUtils.closeWindow(win);
        }
      }
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});

async function checkWindowMenus(win, expectBoth) {
  const doc = win.document;
  function checkShortcut(item, keyId) {
    Assert.ok(!item.disabled, "The window command is enabled");
    Assert.equal(item.getAttribute("key"), keyId);
    Assert.equal(
      item.getAttribute("command"),
      doc.getElementById(keyId).getAttribute("command"),
      "The menu item and shortcut invoke the same command"
    );
  }

  const newWindow = doc.getElementById("menu_newNavigator");
  const privateWindow = doc.getElementById("menu_newPrivateWindow");
  Assert.ok(!newWindow.hidden, "File menu offers a new window");
  checkShortcut(newWindow, "key_newNavigator");
  Assert.equal(!privateWindow.hidden, expectBoth);
  if (expectBoth) {
    checkShortcut(privateWindow, "key_privatebrowsing");
  }

  const appMenu = doc.getElementById("appMenu-popup");
  const shown = BrowserTestUtils.waitForEvent(appMenu, "popupshown");
  EventUtils.synthesizeMouseAtCenter(
    doc.getElementById("PanelUI-menu-button"),
    {},
    win
  );
  await shown;
  try {
    const normal = doc.getElementById("appMenu-new-window-button2");
    const privateItem = doc.getElementById(
      "appMenu-new-private-window-button2"
    );
    Assert.ok(
      BrowserTestUtils.isVisible(normal),
      "App menu offers a new window"
    );
    checkShortcut(normal, "key_newNavigator");
    Assert.equal(BrowserTestUtils.isVisible(privateItem), expectBoth);
    if (expectBoth) {
      checkShortcut(privateItem, "key_privatebrowsing");
    }
  } finally {
    appMenu.hidePopup();
  }
}
