/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */
"use strict";

async function checkNewTab(win, expectedURL) {
  const opened = BrowserTestUtils.waitForNewTab(win.gBrowser);
  win.BrowserCommands.openTab();
  const tab = await opened;
  Assert.equal(tab.linkedBrowser.currentURI.spec, expectedURL);
  BrowserTestUtils.removeTab(tab);
}

add_task(async function test_newTabService() {
  const customURL = "https://example.com/";
  for (const isPrivate of [false, true]) {
    const win = await BrowserTestUtils.openNewBrowserWindow({
      private: isPrivate,
    });
    const defaultURL = isPrivate ? "about:privatebrowsing" : "about:newtab";
    try {
      await checkNewTab(win, defaultURL);

      let changed = TestUtils.topicObserved("newtab-url-changed");
      AboutNewTab.newTabURL = `  ${customURL}  `;
      Assert.equal((await changed)[1], customURL);
      await checkNewTab(win, customURL);

      // Navigating explicitly to about:newtab must bypass the override.
      if (!isPrivate) {
        await BrowserTestUtils.withNewTab(
          { gBrowser: win.gBrowser, url: "about:newtab" },
          async browser => {
            Assert.equal(browser.currentURI.spec, "about:newtab");
            Assert.ok(!browser.contentPrincipal.isSystemPrincipal);
          }
        );
      }

      AboutNewTab.newTabURL = " \t";
      Assert.equal(win.BROWSER_NEW_TAB_URL, "about:blank");

      // Extensions restore the original URL through the setter. Observers
      // receive the shared URL even when a private window opens its own page.
      changed = TestUtils.topicObserved("newtab-url-changed");
      if (isPrivate) {
        AboutNewTab.newTabURL = "about:newtab";
      } else {
        AboutNewTab.resetNewTabURL();
      }
      Assert.equal((await changed)[1], "about:newtab");
      Assert.ok(!AboutNewTab.newTabURLOverridden);
      await checkNewTab(win, defaultURL);
    } finally {
      if (AboutNewTab.newTabURLOverridden) {
        AboutNewTab.resetNewTabURL();
      }
      await BrowserTestUtils.closeWindow(win);
    }
  }
});
