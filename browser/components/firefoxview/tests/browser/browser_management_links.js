/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { BookmarksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BookmarksTestUtils.sys.mjs"
);
const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

const TEST_URL = "https://example.com/?management-link";

add_task(async function test_management_links_open_in_ltr_and_rtl() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Directional bookmark fixture",
    url: TEST_URL,
  });
  await PlacesTestUtils.addVisits(TEST_URL);
  try {
    for (const rtl of [false, true]) {
      await SpecialPowers.pushPrefEnv({
        set: [["intl.l10n.pseudo", rtl ? "bidi" : ""]],
      });
      try {
        for (const section of ["bookmarks", "history"]) {
          let element;
          let contentWindow;
          if (section === "bookmarks") {
            const { component, contentWindow: bookmarksWindow } =
              await BookmarksTestUtils.showBookmarks(window);
            element = await BookmarksTestUtils.revealItem(
              component,
              bookmark.guid
            );
            contentWindow = bookmarksWindow;
          } else {
            const view = await FirefoxViewHandler.getView("history");
            await TestUtils.waitForCondition(() =>
              Array.from(view.lists).some(list =>
                Array.from(list.rowEls).some(row => row.url === TEST_URL)
              )
            );
            const row = Array.from(view.lists)
              .flatMap(list => Array.from(list.rowEls))
              .find(item => item.url === TEST_URL);
            element = row.mainEl;
            contentWindow = view.ownerGlobal;
          }
          await contentWindow.document.l10n.ready;
          await TestUtils.waitForCondition(
            () =>
              contentWindow.getComputedStyle(element).direction ===
              (rtl ? "rtl" : "ltr"),
            "The management link uses the requested text direction"
          );
          element.scrollIntoView({ block: "nearest" });
          const managerTab = FirefoxViewHandler.tab;
          const opened = BrowserTestUtils.waitForNewTab(
            gBrowser,
            TEST_URL,
            true
          );
          EventUtils.synthesizeMouseAtCenter(element, {}, contentWindow);
          const tab = await opened;
          Assert.ok(
            managerTab.isConnected,
            "Opening a management link preserves its management tab"
          );
          Assert.equal(
            tab.linkedBrowser.currentURI.spec,
            TEST_URL,
            `${section} opens its link in ${rtl ? "RTL" : "LTR"} layout`
          );
          BrowserTestUtils.removeTab(tab);
        }
      } finally {
        BookmarksTestUtils.close(window);
        await SpecialPowers.popPrefEnv();
      }
    }
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
    await PlacesUtils.history.clear();
  }
});
