/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_removing_button_should_close_tab() {
  await withFirefoxView({}, async browser => {
    let win = browser.documentGlobal;
    let tab = browser.getTabBrowser().getTabForBrowser(browser);
    let button = win.document.getElementById("firefox-view-button");
    await win.gCustomizeMode.removeFromArea(button, "toolbar-context-menu");
    ok(!tab.isConnected, "Tab should have been removed.");
    isnot(win.gBrowser.selectedTab, tab, "A different tab should be selected.");
  });
  CustomizableUI.reset();
});

add_task(async function test_button_moved() {
  await withFirefoxView({}, async browser => {
    let { FirefoxViewHandler } = browser.documentGlobal;
    CustomizableUI.addWidgetToArea(
      "firefox-view-button",
      CustomizableUI.AREA_NAVBAR,
      0
    );
    is(
      FirefoxViewHandler.button.closest("toolbar").id,
      "nav-bar",
      "Button is in the navigation toolbar"
    );
  });
  await withFirefoxView({}, async browser => {
    let { FirefoxViewHandler } = browser.documentGlobal;
    is(
      FirefoxViewHandler.button.closest("toolbar").id,
      "nav-bar",
      "Button remains in the navigation toolbar"
    );
  });
  CustomizableUI.reset();
});

add_task(async function test_show_all_history_opens_history() {
  try {
    document.getElementById("Browser:ShowAllHistory").doCommand();
    await assertFirefoxViewTabSelected(window);
    const deck =
      gBrowser.selectedBrowser.contentDocument.querySelector("named-deck");
    await TestUtils.waitForCondition(
      () => deck.selectedViewName === "history",
      "Show All History opens the history section"
    );
  } finally {
    closeFirefoxViewTab(window);
  }
});

add_task(async function test_downloads_reuses_management_tab() {
  await withFirefoxView({}, async browser => {
    const win = browser.documentGlobal;
    const tab = win.FirefoxViewHandler.tab;
    win.BrowserCommands.downloadsUI();
    await TestUtils.waitForCondition(
      () =>
        browser.contentDocument.querySelector("named-deck").selectedViewName ===
        "downloads",
      "The downloads command selects the downloads section"
    );
    is(
      win.FirefoxViewHandler.tab,
      tab,
      "Management navigation reuses the existing tab"
    );
    const { DownloadsCommon } = ChromeUtils.importESModule(
      "moz-src:///browser/components/downloads/DownloadsCommon.sys.mjs"
    );
    const indicator = DownloadsCommon.getIndicatorData(win);
    const isSuppressed = () =>
      !!(
        indicator.attentionSuppressed &
        DownloadsCommon.SUPPRESS_CONTENT_AREA_DOWNLOADS_OPEN
      );
    await TestUtils.waitForCondition(
      isSuppressed,
      "Opening downloads suppresses attention"
    );

    await withFirefoxView({ openNewWindow: true }, async otherBrowser => {
      const otherWindow = otherBrowser.ownerGlobal;
      const view = await otherWindow.FirefoxViewHandler.getView("downloads");
      await TestUtils.waitForCondition(
        () =>
          view.downloadsWindow?.document.readyState === "complete" &&
          view.downloadsWindow.document.getElementById("downloadsListBox"),
        "The second downloads page has loaded"
      );
      await otherWindow.FirefoxViewHandler.getView("history");
      ok(isSuppressed(), "Downloads are still visible in the first window");
    });
    ok(isSuppressed(), "Closing the second window keeps attention suppressed");

    await BrowserTestUtils.withNewTab(
      { gBrowser: win.gBrowser, url: "about:blank" },
      async () => {
        await TestUtils.waitForCondition(
          () => !isSuppressed(),
          "Background downloads do not suppress attention"
        );
      }
    );
    await TestUtils.waitForCondition(
      isSuppressed,
      "Returning to downloads suppresses attention"
    );
    win.FirefoxViewHandler.openTab("history");
    await TestUtils.waitForCondition(
      () =>
        browser.contentDocument.querySelector("named-deck").selectedViewName ===
        "history",
      "The history command changes sections"
    );
    is(
      win.FirefoxViewHandler.tab,
      tab,
      "Changing sections keeps the management tab"
    );
    ok(
      !isSuppressed(),
      "A hidden downloads section no longer suppresses attention"
    );
  });
});

add_task(async function test_bookmark_selection_survives_section_switch() {
  const { BookmarksTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/BookmarksTestUtils.sys.mjs"
  );
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Management selection fixture",
    url: "https://example.com/management-selection",
  });
  try {
    await withFirefoxView({}, async browser => {
      const win = browser.documentGlobal;
      const { component: tree } = await BookmarksTestUtils.showBookmarks(win);
      await tree.showInFolder(bookmark.guid);
      Assert.deepEqual(
        tree.treeView.getSelectedTabItems().map(item => item.guid),
        [bookmark.guid],
        "The requested bookmark is selected"
      );
      await win.FirefoxViewHandler.getView("history");
      const { component: restoredTree } =
        await BookmarksTestUtils.showBookmarks(win);
      Assert.equal(
        restoredTree,
        tree,
        "Section changes retain the bookmark view"
      );
      Assert.deepEqual(
        restoredTree.treeView.getSelectedTabItems().map(item => item.guid),
        [bookmark.guid],
        "Returning to bookmarks preserves the selection"
      );
    });
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_management_search_shortcut_from_embedded_views() {
  const [message] = await document.l10n.formatMessages([
    { id: "find-shortcut" },
  ]);
  const key = message.attributes
    .find(attribute => attribute.name === "key")
    .value.toLocaleLowerCase();
  await withFirefoxView({}, async browser => {
    const win = browser.documentGlobal;
    for (const name of ["history", "bookmarks", "downloads"]) {
      const view = await win.FirefoxViewHandler.getView(name);
      await TestUtils.waitForCondition(
        () => view.searchTextbox,
        `${name} search is available`
      );
      const input = view.searchTextbox;
      const contentWindow = input.documentGlobal;
      await contentWindow.customElements.whenDefined("moz-input-search");
      await input.updateComplete;
      await SimpleTest.promiseFocus(contentWindow);
      const focusTarget = contentWindow.document.documentElement;
      focusTarget.setAttribute("tabindex", "-1");
      focusTarget.focus();
      EventUtils.synthesizeKey(key, { accelKey: true }, contentWindow);
      await TestUtils.waitForCondition(
        () => input.matches(":focus-within"),
        `${name} Find shortcut focuses its search`
      );
      ok(
        !win.gBrowser.getCachedFindBar(win.FirefoxViewHandler.tab) ||
          win.gBrowser.getCachedFindBar(win.FirefoxViewHandler.tab).hidden,
        "Management search does not open the browser findbar"
      );
      win.gURLBar.focus();
      EventUtils.synthesizeKey(key, { accelKey: true }, win);
      ok(
        !input.matches(":focus-within"),
        "A chrome shortcut does not refocus the management search"
      );
      win.gBrowser.getCachedFindBar(win.FirefoxViewHandler.tab)?.close();
      focusTarget.removeAttribute("tabindex");
    }
    await BrowserTestUtils.withNewTab("about:blank", async otherBrowser => {
      await SimpleTest.promiseFocus(otherBrowser);
      EventUtils.synthesizeKey(key, { accelKey: true }, win);
      await TestUtils.waitForCondition(() => {
        const findBar = win.gBrowser.getCachedFindBar();
        return findBar && !findBar.hidden;
      }, "A normal tab still opens its browser findbar");
      win.gBrowser.getCachedFindBar().close();
    });
  });
});

add_task(async function test_download_paste_keeps_initiating_privacy() {
  const { PrivateBrowsingUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PrivateBrowsingUtils.sys.mjs"
  );
  const privateWindow = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
  });
  try {
    for (const [owner, other] of [
      [window, privateWindow],
      [privateWindow, window],
    ]) {
      await owner.FirefoxViewHandler.getView("downloads");
      await withFirefoxView({ win: owner }, async browser => {
        await navigateToViewAndWait(browser.contentDocument, "downloads");
        const downloads =
          browser.contentDocument.querySelector("view-downloads");
        const view = await TestUtils.waitForCondition(
          () =>
            downloads.downloadsWindow?.document.getElementById(
              "downloadsListBox"
            )?._placesView,
          "The owning downloads view is ready"
        );
        const frame = downloads.downloadsWindow;
        const clipboard = sinon
          .stub(view, "_getURLFromClipboardData")
          .returns(["https://example.com/download-owner", "download-owner"]);
        const startDownload = sinon.stub(frame, "DownloadURL");
        try {
          await SimpleTest.promiseFocus(other);
          view.cmd_paste();
          ok(startDownload.calledOnce, "Paste starts one download");
          const initiatingDocument = startDownload.firstCall.args[2];
          is(
            initiatingDocument,
            frame.document,
            "The download retains the initiating frame document after focus changes"
          );
          is(
            PrivateBrowsingUtils.isContentWindowPrivate(
              initiatingDocument.defaultView
            ),
            PrivateBrowsingUtils.isWindowPrivate(owner),
            "The initiating privacy matches the owner rather than the other focused window"
          );
        } finally {
          startDownload.restore();
          clipboard.restore();
        }
      });
    }
  } finally {
    await BrowserTestUtils.closeWindow(privateWindow);
  }
});
