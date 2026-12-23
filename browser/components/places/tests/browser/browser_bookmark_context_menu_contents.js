/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/**
 *  Test bookmark context menus in the toolbar and management page.
 */
const SECOND_BOOKMARK_TITLE = "Second Bookmark Title";
const bookmarksInfo = [
  {
    title: "firefox",
    url: "https://example.com",
  },
  {
    title: "rules",
    url: "https://example.com/2",
  },
  {
    title: "yo",
    url: "https://example.com/2",
  },
];
const TEST_URL = "about:mozilla";

XPCOMUtils.defineLazyPreferenceGetter(
  this,
  "userContextEnabled",
  "privacy.userContext.enabled"
);

async function waitForToolbarNode(guid, win = window) {
  let node;
  await BrowserTestUtils.waitForMutationCondition(
    win.document.getElementById("PlacesToolbarItems"),
    { childList: true },
    () => (node = getToolbarNodeForItemGuid(guid, win))
  );
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isVisible(node),
    "Waiting for toolbar node to be visible"
  );
  return node;
}

async function hidePopupAndWait(popup) {
  let hiddenPromise = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
  popup.hidePopup();
  await hiddenPromise;
}

/**
 * Executes a task and awaits for the expected context menu panel to receive
 * the popupshown event, retries if it doesn't fire within a reasonable time.
 * TODO (Bug 2018551): this is a workaround for test failures where the
 * synthesized mouse event is apparently lost when this test is the first to run.
 *
 * @param {DOMElement} contextMenuPanel
 * @param {Function} openingFn
 * @returns {Promise<DOMElement>}
 */
async function openContextMenuWithRetry(contextMenuPanel, openingFn) {
  const attempts = 10;
  for (let i = 0; i < attempts; i++) {
    if (i > 0 && contextMenuPanel.state !== "closed") {
      await hidePopupAndWait(contextMenuPanel);
    }
    const popupPromise = new Promise(resolve => {
      function handler() {
        clearTimeout(timerId);
        contextMenuPanel.removeEventListener("popupshown", handler);
        resolve(true);
      }
      contextMenuPanel.addEventListener("popupshown", handler);
      // Wait for a timeout, then retry if the event didn't fire.
      // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
      let timerId = setTimeout(() => {
        contextMenuPanel.removeEventListener("popupshown", handler);
        info(`popupshown did not fire in time, try ${i + 1} of ${attempts}`);
        resolve(false);
      }, 500);
    });
    await openingFn();
    if (await popupPromise) {
      break;
    }
  }
  return contextMenuPanel;
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["test.wait300msAfterTabSwitch", true]],
  });

  await PlacesUtils.bookmarks.eraseEverything();

  let toolbar = document.getElementById("PersonalToolbar");
  let wasCollapsed = toolbar.collapsed;

  // Uncollapse the personal toolbar if needed.
  if (wasCollapsed) {
    await promiseSetToolbarVisibility(toolbar, true);
  }

  registerCleanupFunction(async () => {
    // Collapse the personal toolbar if needed.
    if (wasCollapsed) {
      await promiseSetToolbarVisibility(toolbar, false);
    }
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

let OptionItemExists = (elementId, doc = document) => {
  let optionItem = doc.getElementById(elementId);

  Assert.ok(optionItem, `Context menu contains the menuitem ${elementId}`);
  Assert.ok(
    BrowserTestUtils.isVisible(optionItem),
    `Context menu option ${elementId} is visible`
  );
};

let OptionItemIsHidden = (elementId, doc = document) => {
  let optionItem = doc.getElementById(elementId);

  Assert.ok(optionItem, `Context menu contains the menuitem ${elementId}`);
  Assert.ok(
    !BrowserTestUtils.isVisible(optionItem),
    `Context menu option ${elementId} is hidden`
  );
};

let OptionsMatchExpected = (contextMenu, expectedOptionItems) => {
  let idList = [];
  for (let elem of contextMenu.children) {
    if (
      BrowserTestUtils.isVisible(elem) &&
      elem.localName !== "menuseparator"
    ) {
      idList.push(elem.id);
    }
  }

  Assert.deepEqual(
    idList.sort(),
    expectedOptionItems.sort(),
    "Content is the same across both lists"
  );
};

let checkContextMenu = async (cbfunc, optionItems, doc = document) => {
  let bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: SECOND_BOOKMARK_TITLE,
    url: TEST_URL,
  });

  await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.unfiledGuid,
    children: bookmarksInfo,
  });

  // Open and check the context menu twice, once with
  // `browser.tabs.loadBookmarksInTabs` set to true and again with it set to
  // false.
  for (let loadBookmarksInNewTab of [true, false]) {
    info(
      `Running checkContextMenu: ` + JSON.stringify({ loadBookmarksInNewTab })
    );

    await SpecialPowers.pushPrefEnv({
      set: [["browser.tabs.loadBookmarksInTabs", loadBookmarksInNewTab]],
    });

    // When `loadBookmarksInTabs` is true, the usual placesContext_open:newtab
    // item is hidden and placesContext_open is shown. The tasks in this test
    // assume that `loadBookmarksInTabs` is false, so when a caller expects
    // placesContext_open:newtab to appear but not placesContext_open, add it to
    // the list of expected items when the pref is set.
    let expectedOptionItems = [...optionItems];
    if (
      loadBookmarksInNewTab &&
      optionItems.includes("placesContext_open:newtab") &&
      !optionItems.includes("placesContext_open")
    ) {
      expectedOptionItems.push("placesContext_open");
    }

    // The caller is responsible for opening the menu, via `cbfunc()`.
    let contextMenu = await cbfunc(bookmark);

    for (let item of expectedOptionItems) {
      OptionItemExists(item, doc);
    }

    OptionsMatchExpected(contextMenu, expectedOptionItems);

    // Check the "default" attributes on placesContext_open and
    // placesContext_open:newtab.
    if (expectedOptionItems.includes("placesContext_open")) {
      Assert.equal(
        doc.getElementById("placesContext_open").getAttribute("default"),
        loadBookmarksInNewTab ? null : "true",
        `placesContext_open has the correct "default" attribute when loadBookmarksInTabs = ${loadBookmarksInNewTab}`
      );
    }
    if (expectedOptionItems.includes("placesContext_open:newtab")) {
      Assert.equal(
        doc.getElementById("placesContext_open:newtab").getAttribute("default"),
        loadBookmarksInNewTab ? "true" : null,
        `placesContext_open:newtab has the correct "default" attribute when loadBookmarksInTabs = ${loadBookmarksInNewTab}`
      );
    }

    await hidePopupAndWait(contextMenu);
    await SpecialPowers.popPrefEnv();
  }

  await PlacesUtils.bookmarks.eraseEverything();
};

add_task(async function test_bookmark_contextmenu_contents() {
  let optionItems = [
    "placesContext_open:newtab",
    "placesContext_open:newcontainertab",
    "placesContext_open:newwindow",
    "placesContext_open:newprivatewindow",
    "placesContext_show_bookmark:info",
    "placesContext_deleteBookmark",
    "placesContext_cut",
    "placesContext_copy",
    "placesContext_paste_group",
    "placesContext_new:bookmark",
    "placesContext_new:folder",
    "placesContext_new:separator",
    "placesContext_showAllBookmarks",
    "toggle_PersonalToolbar",
    "show-other-bookmarks_PersonalToolbar",
  ];
  if (!userContextEnabled) {
    optionItems.splice(
      optionItems.indexOf("placesContext_open:newcontainertab"),
      1
    );
  }

  await checkContextMenu(async function () {
    let toolbarBookmark = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      title: "Bookmark Title",
      url: TEST_URL,
    });

    let toolbarNode = await waitForToolbarNode(toolbarBookmark.guid);
    return openContextMenuWithRetry(
      document.getElementById("placesContext"),
      () => {
        EventUtils.synthesizeMouseAtCenter(
          toolbarNode,
          { button: 2, type: "contextmenu" },
          toolbarNode.documentGlobal
        );
      }
    );
  }, optionItems);

  let tabs = [];

  await checkContextMenu(async function () {
    info("Check context menu after opening context menu on content");
    const toolbarBookmark = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      title: "Bookmark Title",
      url: TEST_URL,
    });

    let toolbarNode = await waitForToolbarNode(toolbarBookmark.guid);

    info("Open context menu on about:config");
    let tab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      "about:config"
    );
    tabs.push(tab);
    const contextMenuOnContent = document.getElementById(
      "contentAreaContextMenu"
    );
    const popupShownPromiseOnContent = BrowserTestUtils.waitForEvent(
      contextMenuOnContent,
      "popupshown"
    );
    EventUtils.synthesizeMouseAtCenter(tab.linkedBrowser, {
      button: 2,
      type: "contextmenu",
    });
    await popupShownPromiseOnContent;
    await hidePopupAndWait(contextMenuOnContent);

    info("Check context menu on bookmark");
    return openContextMenuWithRetry(
      document.getElementById("placesContext"),
      () => {
        EventUtils.synthesizeMouseAtCenter(toolbarNode, {
          button: 2,
          type: "contextmenu",
        });
      }
    );
  }, optionItems);

  // We need to do a thorough cleanup to avoid leaking the window of
  // 'about:config'.
  for (let tab of tabs) {
    const tabClosed = BrowserTestUtils.waitForTabClosing(tab);
    BrowserTestUtils.removeTab(tab);
    await tabClosed;
  }
});

add_task(async function test_empty_contextmenu_contents() {
  let optionItems = [
    "placesContext_openBookmarkContainer:tabs",
    "placesContext_new:bookmark",
    "placesContext_new:folder",
    "placesContext_new:separator",
    "placesContext_paste",
    "placesContext_showAllBookmarks",
    "toggle_PersonalToolbar",
    "show-other-bookmarks_PersonalToolbar",
  ];

  await checkContextMenu(async function () {
    let contextMenu = document.getElementById("placesContext");
    let toolbar = document.querySelector("#PlacesToolbarItems");
    // Use the end of the toolbar because the beginning (and even middle, on
    // some resolutions) might be occluded by the empty toolbar message, which
    // has a different context menu.
    let bounds = toolbar.getBoundingClientRect();
    return openContextMenuWithRetry(contextMenu, () => {
      EventUtils.synthesizeMouse(toolbar, bounds.width - 5, 5, {
        type: "contextmenu",
      });
    });
  }, optionItems);
});

add_task(async function test_separator_contextmenu_contents() {
  let optionItems = [
    "placesContext_delete",
    "placesContext_cut",
    "placesContext_copy",
    "placesContext_paste_group",
    "placesContext_new:bookmark",
    "placesContext_new:folder",
    "placesContext_new:separator",
    "placesContext_showAllBookmarks",
    "toggle_PersonalToolbar",
    "show-other-bookmarks_PersonalToolbar",
  ];

  await checkContextMenu(async function () {
    let sep = await PlacesUtils.bookmarks.insert({
      type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    });

    let toolbarNode = await waitForToolbarNode(sep.guid);
    let contextMenu = document.getElementById("placesContext");
    return openContextMenuWithRetry(contextMenu, () => {
      EventUtils.synthesizeMouseAtCenter(toolbarNode, {
        button: 2,
        type: "contextmenu",
      });
    });
  }, optionItems);
});

add_task(async function test_folder_contextmenu_contents() {
  let optionItems = [
    "placesContext_openBookmarkContainer:tabs",
    "placesContext_show_folder:info",
    "placesContext_deleteFolder",
    "placesContext_cut",
    "placesContext_copy",
    "placesContext_paste_group",
    "placesContext_new:bookmark",
    "placesContext_new:folder",
    "placesContext_new:separator",
    "placesContext_sortBy:name",
    "placesContext_showAllBookmarks",
    "toggle_PersonalToolbar",
    "show-other-bookmarks_PersonalToolbar",
  ];

  await checkContextMenu(async function () {
    let folder = await PlacesUtils.bookmarks.insert({
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    });

    let toolbarNode = await waitForToolbarNode(folder.guid);
    let contextMenu = document.getElementById("placesContext");
    return openContextMenuWithRetry(contextMenu, () => {
      EventUtils.synthesizeMouseAtCenter(toolbarNode, {
        button: 2,
        type: "contextmenu",
      });
    });
  }, optionItems);
});

async function withManagementMenu(component, element, check) {
  const menu = component.topWindow.document.getElementById(
    component.contextMenuId
  );
  const shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
  EventUtils.synthesizeMouseAtCenter(
    element,
    { type: "contextmenu", button: 2 },
    component.documentGlobal
  );
  await shown;
  try {
    await check(id =>
      component.topWindow.document.getElementById(
        `firefoxview-bookmarks-context-${id}`
      )
    );
  } finally {
    await hidePopupAndWait(menu);
  }
}

add_task(async function test_management_context_actions_follow_selection() {
  const folder = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Context folder fixture",
  });
  const [bookmark, separator, second] = await PlacesUtils.bookmarks.insertTree({
    guid: folder.guid,
    children: [
      {
        title: "Context search fixture",
        url: "https://example.com/context-selection",
      },
      { type: PlacesUtils.bookmarks.TYPE_SEPARATOR },
      {
        title: "Context second fixture",
        url: "https://example.com/context-second",
      },
    ],
  });
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const folderElement = await BookmarksTestUtils.revealItem(
      component,
      folder.guid
    );
    await withManagementMenu(component, folderElement, item => {
      Assert.ok(
        !item("edit-bookmark").disabled,
        "A physical folder can be renamed"
      );
      Assert.ok(
        !item("delete-bookmark").disabled,
        "A physical folder can be removed"
      );
      Assert.ok(
        !item("add-bookmark").hidden,
        "A physical folder accepts new bookmarks"
      );
      Assert.ok(
        item("open-in-tab").hidden,
        "A folder uses its bulk-open action"
      );
    });
    const separatorElement = await BookmarksTestUtils.revealItem(
      component,
      separator.guid
    );
    await withManagementMenu(component, separatorElement, item => {
      Assert.ok(
        item("edit-bookmark").hidden,
        "Separators have no bookmark editor"
      );
      Assert.ok(!item("delete-bookmark").disabled, "Separators can be removed");
      Assert.ok(
        item("open-in-tab").hidden,
        "Separators cannot be opened as links"
      );
    });
    const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
    await withManagementMenu(component, row, item => {
      Assert.ok(!item("open-in-tab").hidden, "Bookmarks can be opened in tabs");
      Assert.ok(!item("edit-bookmark").disabled, "Bookmarks can be edited");
      Assert.ok(
        item("show-in-folder").hidden,
        "A physical bookmark is already in its folder"
      );
    });
    const secondRow = await BookmarksTestUtils.revealItem(
      component,
      second.guid
    );
    component.treeView.resetSelection();
    EventUtils.synthesizeMouseAtCenter(row, { accelKey: true }, contentWindow);
    EventUtils.synthesizeMouseAtCenter(
      secondRow,
      { accelKey: true },
      contentWindow
    );
    await TestUtils.waitForCondition(() => row.selected && secondRow.selected);
    await withManagementMenu(component, row, item => {
      Assert.ok(
        item("edit-bookmark").disabled,
        "Multiple bookmarks cannot use the single editor"
      );
      Assert.ok(
        !item("delete-bookmark").disabled,
        "Multiple bookmarks can be removed"
      );
      Assert.ok(
        item("add-bookmark").hidden,
        "A multiple selection does not advertise a single insertion target"
      );
    });
    component.treeView.resetSelection();
    component.searchInput.focus();
    EventUtils.sendString(bookmark.title, contentWindow);
    await TestUtils.waitForCondition(() =>
      component.searchResults.some(item => item.guid === bookmark.guid)
    );
    const searchRow = await BookmarksTestUtils.findBookmarkItemByGuid(
      component.bookmarkList,
      "rowEls",
      bookmark.guid
    );
    await withManagementMenu(component, searchRow, item => {
      Assert.ok(
        !item("show-in-folder").hidden,
        "Search results can reveal their containing folder"
      );
      Assert.ok(
        item("add-bookmark").hidden,
        "Search results do not advertise a physical insertion location"
      );
    });
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});

add_task(async function test_management_bulk_open_uses_selected_links() {
  const root = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Bulk selection fixture",
  });
  const insert = info =>
    PlacesUtils.bookmarks.insert({ parentGuid: root.guid, ...info });
  const firstFolder = await insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "First folder",
  });
  const secondFolder = await insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Second folder",
  });
  const first = await insert({
    parentGuid: firstFolder.guid,
    url: "https://example.com/bulk-first",
  });
  const second = await insert({
    parentGuid: secondFolder.guid,
    url: "https://example.com/bulk-second",
  });
  const separator = await insert({
    type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
  });
  const otherSeparator = await insert({
    type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
  });
  const originalTabs = new Set(gBrowser.tabs);
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    for (const [items, urls] of [
      [
        [firstFolder, secondFolder],
        [first.url.href, second.url.href],
      ],
      [
        [firstFolder, second],
        [first.url.href, second.url.href],
      ],
      [[firstFolder, first], [first.url.href]],
      [[firstFolder, separator], [first.url.href]],
      [[separator, otherSeparator], []],
    ]) {
      const elements = [];
      for (const item of items) {
        elements.push(
          await BookmarksTestUtils.revealItem(component, item.guid)
        );
      }
      component.treeView.resetSelection();
      for (const element of elements) {
        element.scrollIntoView({ block: "nearest" });
        EventUtils.synthesizeMouseAtCenter(
          element.mainEl ?? element,
          { accelKey: true },
          contentWindow
        );
      }
      await TestUtils.waitForCondition(
        () => component.treeView.getSelectedTabItems().length === items.length
      );
      await withManagementMenu(component, elements[0], item => {
        Assert.ok(
          item("edit-bookmark").disabled,
          "A mixed or folder selection has no single-item editor"
        );
        Assert.ok(
          !item("delete-bookmark").disabled,
          "Selected physical items remain removable"
        );
        Assert.equal(
          item("open-all-bookmarks").disabled,
          !urls.length,
          "Bulk opening is available only for a selection with links"
        );
        Assert.ok(
          item("add-bookmark").hidden,
          "Multiple selected items do not define one insertion target"
        );
      });
      if (!urls.length) {
        continue;
      }
      const before = new Set(gBrowser.tabs);
      const loaded = urls.map(url =>
        BrowserTestUtils.waitForNewTab(gBrowser, url, true)
      );
      await activateManagementBookmarkMenuItem(
        component,
        elements[0],
        "firefoxview-bookmarks-context-open-all-bookmarks"
      );
      await Promise.all(loaded);
      const opened = gBrowser.tabs.filter(tab => !before.has(tab));
      Assert.deepEqual(
        opened.map(tab => tab.linkedBrowser.currentURI.spec).sort(),
        [...urls].sort(),
        "Selected folders and rows open their links once, excluding separators"
      );
      for (const tab of opened) {
        BrowserTestUtils.removeTab(tab);
      }
    }
  } finally {
    BookmarksTestUtils.close(window);
    for (const tab of [...gBrowser.tabs]) {
      if (!originalTabs.has(tab)) {
        BrowserTestUtils.removeTab(tab);
      }
    }
    await PlacesUtils.bookmarks.remove(root.guid);
  }
});

add_task(async function test_private_browsing_window() {
  // Test the context menu when in a private browsing window.

  let win = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
  });

  let optionItems = [
    "placesContext_open:newtab",
    // Hidden in private window "placesContext_open:newcontainertab"
    // Hidden in private window "placesContext_open:newwindow"
    "placesContext_open:newprivatewindow",
    "placesContext_show_bookmark:info",
    "placesContext_deleteBookmark",
    "placesContext_cut",
    "placesContext_copy",
    "placesContext_paste_group",
    "placesContext_new:bookmark",
    "placesContext_new:folder",
    "placesContext_new:separator",
  ];

  // Test toolbar.
  await checkContextMenu(
    async function () {
      let toolbarBookmark = await PlacesUtils.bookmarks.insert({
        parentGuid: PlacesUtils.bookmarks.toolbarGuid,
        title: "Bookmark Title",
        url: TEST_URL,
      });

      let toolbarNode = await waitForToolbarNode(toolbarBookmark.guid, win);
      let contextMenu = win.document.getElementById("placesContext");
      return openContextMenuWithRetry(contextMenu, () => {
        EventUtils.synthesizeMouseAtCenter(
          toolbarNode,
          { button: 2, type: "contextmenu" },
          toolbarNode.documentGlobal
        );
      });
    },
    [
      ...optionItems,
      "placesContext_showAllBookmarks",
      "toggle_PersonalToolbar",
      "show-other-bookmarks_PersonalToolbar",
    ],
    win.document
  );

  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Private management fixture",
    url: TEST_URL,
  });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(win);
    const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
    await withManagementMenu(component, row, item => {
      Assert.ok(
        item("open-in-container-tab").hidden,
        "Private management does not expose container tabs"
      );
      Assert.ok(
        item("open-in-window").hidden,
        "Private management does not offer to open a bookmark outside private browsing"
      );
      Assert.ok(
        !item("open-in-private-window").hidden,
        "Private bookmarks can open another private window"
      );
      Assert.ok(
        !item("edit-bookmark").disabled,
        "Private management retains bookmark editing"
      );
    });
  } finally {
    BookmarksTestUtils.close(win);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }

  await BrowserTestUtils.closeWindow(win);
});
