/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

const { showBookmarks, openToolbarFolder } = BookmarksTestUtils;

const TEST_URL = "https://example.com/";
const BOOKMARK_DIALOG_URL =
  "chrome://browser/content/places/bookmarkProperties.xhtml";

async function addFolderViaContextMenu(triggerEl) {
  const dialogPromise = BrowserTestUtils.promiseAlertDialogOpen(
    null,
    BOOKMARK_DIALOG_URL,
    {
      isSubDialog: true,
      callback: async dialog => {
        await dialog.document.mozSubdialogReady;
        EventUtils.synthesizeKey("VK_RETURN", {}, dialog);
      },
    }
  );
  await activateContextMenuItem(
    triggerEl,
    "firefoxview-bookmarks-context-add-folder"
  );
  await dialogPromise;
  // Wait for the dialog's save() to fully complete. NewFolder inserts the
  // folder at the end of the parent and then moves it to the requested index
  // in a second step (bug 1388097); the bookmark-added notification fires
  // before that move, so we must wait for the whole operation to settle.
  return PlacesUIUtils.lastBookmarkDialogDeferred.promise;
}

async function addBookmarkViaContextMenu(triggerEl, url) {
  const dialogPromise = BrowserTestUtils.promiseAlertDialogOpen(
    null,
    BOOKMARK_DIALOG_URL,
    {
      isSubDialog: true,
      callback: async dialog => {
        await dialog.document.mozSubdialogReady;
        // The add-bookmark dialog opens with an empty location, which keeps
        // the accept button disabled. Set a URL and fire an input event so the
        // button enables before we confirm.
        const locationField = dialog.document.getElementById(
          "editBMPanel_locationField"
        );
        locationField.value = url;
        locationField.dispatchEvent(
          new dialog.Event("input", { bubbles: true })
        );
        EventUtils.synthesizeKey("VK_RETURN", {}, dialog);
      },
    }
  );
  await activateContextMenuItem(
    triggerEl,
    "firefoxview-bookmarks-context-add-bookmark"
  );
  await dialogPromise;
  return PlacesUIUtils.lastBookmarkDialogDeferred.promise;
}

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  });
});

add_task(async function test_bookmarks_panel_opens() {
  const { component } = await showBookmarks(window);
  ok(component, "Bookmarks panel component is present.");

  ok(
    FirefoxViewHandler.tab.selected,
    "The bookmarks management page is selected."
  );
  ok(component.searchInput, "Search input is rendered.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_shows_toolbar_folder() {
  const bookmark = await addBookmark();

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const folders = tabList.folderEls;
  Assert.greater(folders.length, 0, "At least one folder is rendered.");

  const summaries = [...folders].map(d =>
    d.querySelector("summary .bookmark-folder-title").textContent.trim()
  );
  ok(
    summaries.some(s => !!s.length),
    "Folder summaries have content."
  );

  await PlacesUtils.bookmarks.remove(bookmark);
  BookmarksTestUtils.close(window);
});

async function testBookmarkTitleRendering(bookmarkInfo, title, message) {
  const bookmark = await addBookmark(bookmarkInfo);

  const { component } = await showBookmarks(window);
  const row = await getBookmarkRow(component.bookmarkList, bookmark);
  Assert.equal(row.title, title, message);
  await assertRowTooltip(
    row,
    `${title}\n${bookmark.url.href}`,
    "Tooltip shows the title and URL."
  );

  await PlacesUtils.bookmarks.remove(bookmark);
  BookmarksTestUtils.close(window);
}

add_task(async function test_bookmarks_shows_bookmark_in_folder() {
  await testBookmarkTitleRendering(
    { title: "My Test Page", url: "https://example.com" },
    "My Test Page",
    "If a bookmark has title set, use that title."
  );
  await testBookmarkTitleRendering(
    { title: "", url: "https://example.com" },
    "example.com/",
    "If a bookmark has no title, generate one from its URI."
  );
  await testBookmarkTitleRendering(
    { title: "", url: "about:robots" },
    PlacesUIUtils.promptLocalization.formatValueSync("places-no-title"),
    "If the URI is an about: page, use placeholder string."
  );
});

add_task(async function test_bookmarks_search_filters_results() {
  const bm1 = await addBookmark({
    title: "Apple Cider",
    url: "https://example.com/",
  });
  const bm2 = await addBookmark({
    title: "Banana Split",
    url: "https://example.org/",
  });

  const { component, contentWindow } = await showBookmarks(window);
  ok(component.searchInput, "Search input is present.");

  info("Search for 'Apple'.");
  EventUtils.synthesizeMouseAtCenter(component.searchInput, {}, contentWindow);
  EventUtils.sendString("Apple", contentWindow);

  await BrowserTestUtils.waitForMutationCondition(
    component.shadowRoot,
    { childList: true, subtree: true },
    () => component.searchResults?.length > 0
  );

  Assert.equal(component.searchQuery, "Apple", "Search query is set.");
  const results = component.searchResults;
  Assert.equal(results.length, 1, "One search result found.");
  Assert.equal(results[0].title, "Apple Cider", "Correct bookmark found.");

  info("Search for a term with no matches.");
  EventUtils.synthesizeMouseAtCenter(component.searchInput, {}, contentWindow);
  EventUtils.sendString(" ZZZNOMATCH", contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    component.shadowRoot,
    { childList: true, subtree: true },
    () => component.searchResults?.length === 0 && component.searchQuery !== ""
  );
  Assert.equal(
    component.searchResults.length,
    0,
    "No results for bogus query."
  );

  await PlacesUtils.bookmarks.remove(bm1);
  await PlacesUtils.bookmarks.remove(bm2);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_search_results_show_tab_list() {
  const bm = await addBookmark({ title: "SearchTarget", url: TEST_URL });

  const { component, contentWindow } = await showBookmarks(window);

  EventUtils.synthesizeMouseAtCenter(component.searchInput, {}, contentWindow);
  EventUtils.sendString("SearchTarget", contentWindow);

  await BrowserTestUtils.waitForMutationCondition(
    component.shadowRoot,
    { childList: true, subtree: true },
    () => component.bookmarkList && component.searchResults?.length === 1
  );

  ok(component.bookmarkList, "Search results tab list is shown.");

  const header = component.shadowRoot.querySelector(
    "[data-l10n-id='firefoxview-search-results-header']"
  );
  ok(header, "Search results header is shown.");

  await PlacesUtils.bookmarks.remove(bm);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_searchbox_focus_and_context_menu() {
  const { component, contentWindow } = await showBookmarks(window);
  const { searchInput } = component;

  ok(component.shadowRoot.activeElement, "check activeElement is present");
  Assert.equal(
    component.shadowRoot.activeElement,
    searchInput,
    "Check search box is focused"
  );

  const promisePopupShown = BrowserTestUtils.waitForEvent(
    contentWindow,
    "popupshown"
  );
  EventUtils.synthesizeMouseAtCenter(
    searchInput,
    { type: "contextmenu", button: 2 },
    contentWindow
  );
  const { target: menu } = await promisePopupShown;
  Assert.equal(
    menu.id,
    "textbox-contextmenu",
    "The edit context menu is shown for the search input."
  );
  menu.hidePopup();

  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_folder_expand_collapse() {
  const folder = await addFolder("ExpandableFolder");
  await addBookmark({ title: "Inside Folder", parentGuid: folder.guid });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  ok(toolbarDetails, "Toolbar folder details element found.");

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.folderEls[0]
  );

  const folderDetails = nestedList.folderEls[0];
  ok(folderDetails, "Nested folder is rendered as a <details> element.");

  const summary = folderDetails.querySelector("summary");
  Assert.equal(
    summary.querySelector(".bookmark-folder-title").textContent.trim(),
    "ExpandableFolder",
    "Folder label matches."
  );

  const wasOpen = folderDetails.open;
  summary.click();
  await BrowserTestUtils.waitForMutationCondition(
    folderDetails,
    { attributes: true },
    () => folderDetails.open !== wasOpen
  );
  Assert.notEqual(folderDetails.open, wasOpen, "Folder toggled open/closed.");

  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_panel_updates_on_places_event() {
  const { component } = await showBookmarks(window);

  const bm = await addBookmark({ title: "Dynamic Bookmark" });

  function findInTree(node, title) {
    if (node.title === title) {
      return true;
    }
    for (const child of node.children ?? []) {
      if (findInTree(child, title)) {
        return true;
      }
    }
    return false;
  }

  await BrowserTestUtils.waitForMutationCondition(
    component.bookmarkList.shadowRoot,
    { childList: true, subtree: true },
    () => findInTree(component.bookmarks, "Dynamic Bookmark")
  );

  await PlacesUtils.bookmarks.remove(bm);

  await BrowserTestUtils.waitForMutationCondition(
    component.bookmarkList.shadowRoot,
    { childList: true, subtree: true },
    () => !findInTree(component.bookmarks, "Dynamic Bookmark")
  );

  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_context_menu_bookmark() {
  const bm = await addBookmark({ title: "Context Menu Bookmark" });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.rowEls[0]
  );

  const row = nestedList.rowEls[0];
  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  await openAndWaitForContextMenu(contextMenu, row.mainEl, () => {});

  ok(
    !document.getElementById("firefoxview-bookmarks-context-open-in-tab")
      .hidden,
    "Open in tab is visible for a bookmark."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-open-all-bookmarks")
      .hidden,
    "Open all bookmarks is hidden for a bookmark."
  );
  ok(
    !document.getElementById("firefoxview-bookmarks-context-edit-bookmark")
      .hidden,
    "Edit bookmark is visible."
  );
  ok(
    !document.getElementById("firefoxview-bookmarks-context-delete-bookmark")
      .hidden,
    "Delete bookmark is visible."
  );
  ok(
    !document.getElementById("firefoxview-bookmarks-context-copy-link").hidden,
    "Copy link is visible for a bookmark."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-show-in-folder")
      .hidden,
    "Show in Folder is hidden when not searching."
  );

  contextMenu.hidePopup();
  await PlacesUtils.bookmarks.remove(bm);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_search_context_menu_show_in_folder() {
  const folder = await addFolder("Outer");
  const bm = await addBookmark({
    title: "FindMe",
    url: TEST_URL,
    parentGuid: folder.guid,
  });

  const { component, contentWindow } = await showBookmarks(window);

  info("Search for the nested bookmark.");
  EventUtils.synthesizeMouseAtCenter(component.searchInput, {}, contentWindow);
  EventUtils.sendString("FindMe", contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    component.shadowRoot,
    { childList: true, subtree: true },
    () => component.searchResults?.length === 1
  );

  const resultsList = component.bookmarkList;
  await BrowserTestUtils.waitForMutationCondition(
    resultsList.shadowRoot,
    { childList: true, subtree: true },
    () => resultsList.rowEls[0]?.guid === bm.guid
  );
  const row = resultsList.rowEls[0];

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  await openAndWaitForContextMenu(contextMenu, row.mainEl, () => {});

  ok(
    !document.getElementById("firefoxview-bookmarks-context-show-in-folder")
      .hidden,
    "Show in Folder is visible in search results."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-copy-link").hidden,
    "Copy Link is hidden in search results."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-paste").hidden,
    "Paste is hidden in search results."
  );
  for (const id of [
    "firefoxview-bookmarks-context-sep-edit-copy",
    "firefoxview-bookmarks-context-sep-add",
    "firefoxview-bookmarks-context-add-bookmark",
    "firefoxview-bookmarks-context-add-folder",
    "firefoxview-bookmarks-context-add-separator",
  ]) {
    ok(
      document.getElementById(id).hidden,
      `${id} is hidden in search results.`
    );
  }

  info("Activate Show in Folder.");
  const promiseHidden = BrowserTestUtils.waitForPopupEvent(
    contextMenu,
    "hidden"
  );
  contextMenu.activateItem(
    document.getElementById("firefoxview-bookmarks-context-show-in-folder")
  );
  await promiseHidden;

  await TestUtils.waitForCondition(
    () => component.searchQuery === "",
    "Search is cleared after Show in Folder."
  );

  const tabList = component.bookmarkList;
  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const findRow = list => {
    if (!list) {
      return null;
    }
    for (const r of list.rowEls ?? []) {
      if (r.guid === bm.guid) {
        return r;
      }
    }
    for (const details of list.folderEls ?? []) {
      const sublist = details.querySelector("bookmark-list");
      const found = findRow(sublist);
      if (found) {
        return found;
      }
    }
    return null;
  };

  await TestUtils.waitForCondition(
    () => findRow(tabList),
    "The bookmark row appears in the tree view after Show in Folder."
  );
  const revealedRow = findRow(tabList);
  await TestUtils.waitForCondition(
    () => revealedRow.selected,
    "The bookmark row is visually selected after Show in Folder."
  );

  await PlacesUtils.bookmarks.remove(bm);
  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_context_menu_folder() {
  const folder = await addFolder("Context Menu Folder");
  await addBookmark({ title: "In Folder", parentGuid: folder.guid });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.folderEls[0]
  );

  const folderDetails = nestedList.folderEls[0];
  const summary = folderDetails.querySelector("summary");

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  await openAndWaitForContextMenu(contextMenu, summary, () => {});

  ok(
    !document.getElementById("firefoxview-bookmarks-context-open-all-bookmarks")
      .hidden,
    "Open all bookmarks is visible for a folder."
  );
  ok(
    !document.getElementById("firefoxview-bookmarks-context-open-all-bookmarks")
      .disabled,
    "Open all bookmarks is enabled for a folder with bookmark items."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-open-in-tab").hidden,
    "Open in tab is hidden for a folder."
  );
  ok(
    document.getElementById("firefoxview-bookmarks-context-copy-link").hidden,
    "Copy link is hidden for a folder."
  );
  ok(
    !document.getElementById("firefoxview-bookmarks-context-sort-by-name")
      .hidden,
    "Sort by name is visible for a folder."
  );

  contextMenu.hidePopup();
  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(
  async function test_bookmarks_context_menu_folder_without_bookmark_items() {
    const folder = await addFolder("Subfolders Only");
    await addFolder("Nested Folder", folder.guid);

    const { component } = await showBookmarks(window);
    const tabList = component.bookmarkList;

    const toolbarDetails = await openToolbarFolder(tabList);

    const nestedList = toolbarDetails.querySelector("bookmark-list");
    await BrowserTestUtils.waitForMutationCondition(
      nestedList.shadowRoot,
      { childList: true, subtree: true },
      () => nestedList.folderEls[0]
    );

    const folderDetails = nestedList.folderEls[0];
    const summary = folderDetails.querySelector("summary");

    const contextMenu = document.getElementById(
      "firefoxview-bookmarks-context-menu"
    );
    await openAndWaitForContextMenu(contextMenu, summary, () => {});

    ok(
      !document.getElementById(
        "firefoxview-bookmarks-context-open-all-bookmarks"
      ).hidden,
      "Open all bookmarks is visible for a folder with only subfolders."
    );
    ok(
      document.getElementById(
        "firefoxview-bookmarks-context-open-all-bookmarks"
      ).disabled,
      "Open all bookmarks is disabled for a folder with no bookmark items."
    );

    contextMenu.hidePopup();
    await PlacesUtils.bookmarks.remove({ guid: folder.guid });
    BookmarksTestUtils.close(window);
  }
);

add_task(async function test_add_folder_before_right_clicked_bookmark() {
  await addBookmark({ title: "Alpha", url: "https://example.com/a" });
  const bmB = await addBookmark({
    title: "Beta",
    url: "https://example.com/b",
  });
  await addBookmark({ title: "Gamma", url: "https://example.com/c" });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const rowB = await getBookmarkRow(tabList, bmB);
  const { index: indexB } = await PlacesUtils.bookmarks.fetch(bmB.guid);

  const newFolderGuid = await addFolderViaContextMenu(rowB.mainEl);
  info(`newFolderGuid: ${newFolderGuid}`);
  const newFolder = await PlacesUtils.bookmarks.fetch(newFolderGuid);
  info(`newFolder index: ${newFolder.index}`);

  is(
    newFolder.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "New folder is created in the right-clicked bookmark's parent."
  );
  is(
    newFolder.index,
    indexB,
    "New folder is created just before the right-clicked bookmark."
  );
  const movedB = await PlacesUtils.bookmarks.fetch(bmB.guid);
  is(
    movedB.index,
    indexB + 1,
    "The right-clicked bookmark is pushed down by the new folder."
  );

  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_add_folder_into_right_clicked_folder() {
  const folder = await addFolder("Parent Folder");
  await addBookmark({
    title: "Child One",
    url: "https://example.com/1",
    parentGuid: folder.guid,
  });
  await addBookmark({
    title: "Child Two",
    url: "https://example.com/2",
    parentGuid: folder.guid,
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const folderDetails = await getBookmarkFolder(tabList, folder);
  const summary = folderDetails.querySelector("summary");

  const newFolderGuid = await addFolderViaContextMenu(summary);

  const newFolder = await PlacesUtils.bookmarks.fetch(newFolderGuid);
  is(
    newFolder.parentGuid,
    folder.guid,
    "New folder is created inside the right-clicked folder."
  );
  is(
    newFolder.index,
    2,
    "New folder is appended at the end of the right-clicked folder."
  );

  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_add_bookmark_before_right_clicked_bookmark() {
  await addBookmark({ title: "Alpha", url: "https://example.com/a" });
  const bmB = await addBookmark({
    title: "Beta",
    url: "https://example.com/b",
  });
  await addBookmark({ title: "Gamma", url: "https://example.com/c" });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const rowB = await getBookmarkRow(tabList, bmB);
  const { index: indexB } = await PlacesUtils.bookmarks.fetch(bmB.guid);

  const newBookmarkGuid = await addBookmarkViaContextMenu(
    rowB.mainEl,
    "https://example.com/new"
  );
  const newBookmark = await PlacesUtils.bookmarks.fetch(newBookmarkGuid);

  is(
    newBookmark.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "New bookmark is created in the right-clicked bookmark's parent."
  );
  is(
    newBookmark.index,
    indexB,
    "New bookmark is created just before the right-clicked bookmark."
  );
  const movedB = await PlacesUtils.bookmarks.fetch(bmB.guid);
  is(
    movedB.index,
    indexB + 1,
    "The right-clicked bookmark is pushed down by the new bookmark."
  );

  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_add_bookmark_into_right_clicked_folder() {
  const folder = await addFolder("Parent Folder");
  await addBookmark({
    title: "Child One",
    url: "https://example.com/1",
    parentGuid: folder.guid,
  });
  await addBookmark({
    title: "Child Two",
    url: "https://example.com/2",
    parentGuid: folder.guid,
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const folderDetails = await getBookmarkFolder(tabList, folder);
  const summary = folderDetails.querySelector("summary");

  const newBookmarkGuid = await addBookmarkViaContextMenu(
    summary,
    "https://example.com/new"
  );

  const newBookmark = await PlacesUtils.bookmarks.fetch(newBookmarkGuid);
  is(
    newBookmark.parentGuid,
    folder.guid,
    "New bookmark is created inside the right-clicked folder."
  );
  is(
    newBookmark.index,
    2,
    "New bookmark is appended at the end of the right-clicked folder."
  );

  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_copy_writes_all_flavors() {
  const bookmark = await addBookmark({
    title: "Copy Me",
    url: "https://example.com/copy",
  });

  const { component } = await showBookmarks(window);
  const row = await getBookmarkRow(component.bookmarkList, bookmark);
  await activateContextMenuItem(
    row.mainEl,
    "firefoxview-bookmarks-context-copy"
  );

  for (const flavor of [
    PlacesUtils.TYPE_X_MOZ_PLACE,
    PlacesUtils.TYPE_X_MOZ_URL,
    PlacesUtils.TYPE_PLAINTEXT,
  ]) {
    ok(
      Services.clipboard.hasDataMatchingFlavors(
        [flavor],
        Ci.nsIClipboard.kGlobalClipboard
      ),
      `Clipboard has the ${flavor} flavor.`
    );
  }

  // Check text/plain flavor saved in clipboard holds the expected bookmark url
  const xferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  xferable.init(null);
  xferable.addDataFlavor(PlacesUtils.TYPE_PLAINTEXT);
  Services.clipboard.getData(xferable, Ci.nsIClipboard.kGlobalClipboard);
  const plain = {};
  xferable.getTransferData(PlacesUtils.TYPE_PLAINTEXT, plain);
  is(
    plain.value.QueryInterface(Ci.nsISupportsString).data,
    "https://example.com/copy",
    "text/plain flavor holds the bookmark URL."
  );

  Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_copy_paste_into_folder() {
  const bm = await addBookmark({
    title: "Copy and Paste Me",
    url: "https://example.com/paste",
  });
  const folder = await addFolder("Paste Target Folder");
  await addBookmark({
    title: "Inside Folder Already",
    url: "https://example.com/existing-in-paste-folder",
    parentGuid: folder.guid,
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const row = await getBookmarkRow(tabList, bm);
  await activateContextMenuItem(
    row.mainEl,
    "firefoxview-bookmarks-context-copy"
  );

  const folderDetails = await getBookmarkFolder(tabList, folder);
  const summary = folderDetails.querySelector("summary");
  const promiseAdded = PlacesTestUtils.waitForNotification("bookmark-added");

  await activateContextMenuItem(summary, "firefoxview-bookmarks-context-paste");
  const [{ guid: pastedGuid }] = await promiseAdded;

  const pasted = await PlacesUtils.bookmarks.fetch(pastedGuid);
  is(
    pasted.parentGuid,
    folder.guid,
    "The copied bookmark is pasted inside the folder."
  );
  is(
    pasted.url.href,
    "https://example.com/paste",
    "The pasted bookmark has the right URL."
  );
  ok(
    await PlacesUtils.bookmarks.fetch(bm.guid),
    "The original bookmark still exists after a copy."
  );

  Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_cut_moves_after_paste() {
  const bm = await addBookmark({
    title: "Cut Me",
    url: "https://example.com/cut",
  });
  const folder = await addFolder("Paste Target Folder");
  await addBookmark({
    title: "Inside Folder Already",
    url: "https://example.com/existing",
    parentGuid: folder.guid,
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const row = await getBookmarkRow(tabList, bm);
  await activateContextMenuItem(
    row.mainEl,
    "firefoxview-bookmarks-context-cut"
  );

  ok(
    await PlacesUtils.bookmarks.fetch(bm.guid),
    "The bookmark still exists after being cut, before pasting."
  );

  const folderDetails = await getBookmarkFolder(tabList, folder);
  const summary = folderDetails.querySelector("summary");
  await activateContextMenuItem(summary, "firefoxview-bookmarks-context-paste");

  await TestUtils.waitForCondition(async () => {
    const moved = await PlacesUtils.bookmarks.fetch(bm.guid);
    return moved?.parentGuid === folder.guid;
  }, "Cut bookmark is moved into the folder.");

  const moved = await PlacesUtils.bookmarks.fetch(bm.guid);
  isnot(
    moved.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "The bookmark is no longer in its original parent."
  );

  Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
  await PlacesUtils.bookmarks.eraseEverything();
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_delete_via_context_menu() {
  const bookmark = await addBookmark({ title: "Delete Me" });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const row = await getBookmarkRow(tabList, bookmark);

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  const promiseRemoved =
    PlacesTestUtils.waitForNotification("bookmark-removed");
  await openAndWaitForContextMenu(contextMenu, row.mainEl, () =>
    contextMenu.activateItem(
      document.getElementById("firefoxview-bookmarks-context-delete-bookmark")
    )
  );
  await promiseRemoved;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => !row.isConnected
  );

  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_empty_folder_shows_label() {
  const folder = await addFolder("Empty Folder");

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.folderLabelEl
  );

  ok(nestedList.folderLabelEl, "Empty folder renders as a label element.");
  Assert.equal(
    nestedList.folderLabelEl
      .querySelector(".bookmark-folder-title")
      .textContent.trim(),
    "Empty Folder",
    "Empty folder label text matches."
  );
  Assert.equal(
    nestedList.folderLabelEl.getAttribute("role"),
    "treeitem",
    "Empty folder has a treeitem role."
  );
  Assert.equal(
    nestedList.folderLabelEl.getAttribute("aria-label"),
    "Empty Folder",
    "Empty folder has an accessible name matching its title."
  );

  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_context_command_only_affects_owning_view() {
  const first = await addBookmark({ title: "First context fixture" });
  const second = await addBookmark({ title: "Second context fixture" });
  const menu = document.getElementById("firefoxview-bookmarks-context-menu");
  let otherTab;
  try {
    const { component: firstTree } = await showBookmarks(window);
    const firstRow = await getBookmarkRow(firstTree.bookmarkList, first);
    await openAndWaitForContextMenu(menu, firstRow.mainEl);
    const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.hidePopup();
    await hidden;

    otherTab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      "about:firefoxview#bookmarks"
    );
    const view = await TestUtils.waitForCondition(() => {
      const element =
        otherTab.linkedBrowser.contentDocument.querySelector("view-bookmarks");
      return element?.renderRoot.querySelector("iframe") && element;
    }, "The second management document creates its bookmark view");
    const secondTree = await view.getTree();
    const secondRow = await getBookmarkRow(secondTree.bookmarkList, second);
    const removed = PlacesTestUtils.waitForNotification("bookmark-removed");
    await activateContextMenuItem(
      secondRow.mainEl,
      "firefoxview-bookmarks-context-delete-bookmark"
    );
    await removed;

    Assert.ok(
      await PlacesUtils.bookmarks.fetch(first.guid),
      "A command from the second view does not delete the first view's previous target"
    );
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(second.guid),
      null,
      "The command deletes the bookmark selected in the owning view"
    );
  } finally {
    menu.hidePopup();
    if (otherTab) {
      BrowserTestUtils.removeTab(otherTab);
    }
    BookmarksTestUtils.close(window);
    for (const bookmark of [first, second]) {
      if (await PlacesUtils.bookmarks.fetch(bookmark.guid)) {
        await PlacesUtils.bookmarks.remove(bookmark.guid);
      }
    }
  }
});

async function withBookmarkMetadataFixture(callback) {
  const folder = await addFolder("Metadata fixture");
  const urls = ["c", "a", "b"].map(
    part => `https://example.com/bookmark-metadata-${part}`
  );
  const titles = ["Cedar", "Aspen", "Birch"];
  const tags = ["metadata-c", "metadata-a", "metadata-b"];
  const bookmarks = [];
  try {
    for (let index = 0; index < urls.length; index++) {
      const item = await addBookmark({
        url: urls[index],
        title: titles[index],
        parentGuid: folder.guid,
      });
      bookmarks.push(item);
      PlacesUtils.tagging.tagURI(Services.io.newURI(item.url.href), [
        tags[index],
      ]);
      await PlacesUtils.bookmarks.update({
        guid: item.guid,
        dateAdded: new Date(2024, 0, [3, 1, 2][index]),
        lastModified: new Date(2024, 0, [10, 12, 11][index]),
      });
      await PlacesUtils.history.insert({
        url: urls[index],
        visits: Array.from({ length: [3, 1, 2][index] }, (_, visit) => ({
          date: new Date(2024, 0, [1, 5, 3][index] + visit, 12),
        })),
      });
    }
    const { component, contentWindow } = await showBookmarks(window);
    await callback({ component, contentWindow, folder, bookmarks, urls, tags });
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
    for (let index = 0; index < bookmarks.length; index++) {
      PlacesUtils.tagging.untagURI(Services.io.newURI(urls[index]), [
        tags[index],
        "metadata-z",
      ]);
    }
    await PlacesUtils.history.remove(urls);
  }
}

add_task(async function test_bookmark_view_order_preserves_manual_positions() {
  await withBookmarkMetadataFixture(
    async ({ component, contentWindow, folder, bookmarks }) => {
      for (const [field, expected] of [
        ["title", [1, 2, 0]],
        ["url", [1, 2, 0]],
        ["tags", [1, 2, 0]],
        ["lastVisitTime", [1, 2, 0]],
        ["visitCount", [0, 2, 1]],
        ["dateAdded", [0, 2, 1]],
        ["lastModified", [1, 2, 0]],
      ]) {
        await chooseBookmarkViewOrder(component, contentWindow, field);
        let list = await getBookmarkList(component.bookmarkList, folder.guid);
        Assert.deepEqual(
          Array.from(list.tabItems, item => item.guid),
          expected.map(index => bookmarks[index].guid),
          `The view sorts by ${field}`
        );
        await chooseBookmarkViewOrder(
          component,
          contentWindow,
          field,
          !component.sortDescending
        );
        list = await getBookmarkList(component.bookmarkList, folder.guid);
        Assert.deepEqual(
          Array.from(list.tabItems, item => item.guid),
          [...expected].reverse().map(index => bookmarks[index].guid),
          "The reverse direction keeps every bookmark"
        );
        for (let index = 0; index < bookmarks.length; index++) {
          Assert.equal(
            (await PlacesUtils.bookmarks.fetch(bookmarks[index].guid)).index,
            index,
            "View ordering does not rewrite stored positions"
          );
        }
      }
      await chooseBookmarkViewOrder(component, contentWindow, "none");
      const list = await getBookmarkList(component.bookmarkList, folder.guid);
      Assert.deepEqual(
        Array.from(list.tabItems, item => item.guid),
        bookmarks.map(item => item.guid),
        "Manual order is restored without a database migration"
      );
    }
  );
});

add_task(async function test_bookmark_metadata_live_updates() {
  await withBookmarkMetadataFixture(
    async ({ component, contentWindow, folder, bookmarks, urls }) => {
      await chooseBookmarkViewOrder(component, contentWindow, "visitCount");
      await PlacesUtils.history.insert({
        url: urls[1],
        visits: Array.from({ length: 4 }, (_, i) => ({
          date: new Date(Date.now() - i),
        })),
      });
      const currentChildren = () =>
        component.bookmarks.children
          .find(item => item.guid === PlacesUtils.bookmarks.toolbarGuid)
          .children.find(item => item.guid === folder.guid).children;
      await TestUtils.waitForCondition(
        () =>
          currentChildren()[0].guid === bookmarks[1].guid &&
          currentChildren()[0].visitCount === 5
      );
      const row = await getBookmarkRow(component.bookmarkList, bookmarks[1]);
      EventUtils.synthesizeMouseAtCenter(
        row.mainEl,
        { ctrlKey: true },
        contentWindow
      );
      await component.updateComplete;
      const details = component.shadowRoot.querySelector(".bookmarks-details");
      details.open = true;
      Assert.equal(
        details.querySelector('[data-field="url"]').textContent.trim(),
        urls[1],
        "Details expose the exact address"
      );
      Assert.equal(
        details.querySelector('[data-field="tags"]').textContent.trim(),
        "metadata-a",
        "Details expose the tags"
      );
      Assert.equal(
        details.querySelector('[data-field="visitCount"]').textContent.trim(),
        "5",
        "Details expose the updated visit count"
      );
      const created = details.querySelector('[data-field="dateAdded"] time');
      Assert.equal(
        JSON.parse(created.dataset.l10nArgs).time,
        new Date(2024, 0, 1).getTime(),
        "Details preserve bookmark creation time"
      );
      await chooseBookmarkViewOrder(component, contentWindow, "dateAdded");
      await PlacesUtils.bookmarks.update({
        guid: bookmarks[1].guid,
        dateAdded: new Date(2024, 1, 1),
        lastModified: new Date(2024, 1, 2),
      });
      await TestUtils.waitForCondition(
        () => currentChildren()[0].guid === bookmarks[1].guid
      );
      await PlacesUtils.history.clear();
      await TestUtils.waitForCondition(() =>
        currentChildren().every(
          item => item.visitCount === 0 && item.lastVisitTime === 0
        )
      );
      Assert.deepEqual(
        currentChildren()
          .map(item => item.guid)
          .sort(),
        bookmarks.map(item => item.guid).sort(),
        "Clearing history retains the bookmarks and their tags"
      );
    }
  );
});

add_task(async function test_sorted_bookmark_paste_appends_to_parent() {
  await withBookmarkMetadataFixture(
    async ({ component, contentWindow, folder, bookmarks, urls }) => {
      await chooseBookmarkViewOrder(component, contentWindow, "title");
      let source = await getBookmarkRow(component.bookmarkList, bookmarks[0]);
      EventUtils.synthesizeMouseAtCenter(
        source.mainEl,
        { ctrlKey: true },
        contentWindow
      );
      await SimpleTest.promiseClipboardChange(urls[0], () =>
        EventUtils.synthesizeKey("c", { accelKey: true }, contentWindow)
      );
      const target = await getBookmarkRow(component.bookmarkList, bookmarks[1]);
      EventUtils.synthesizeMouseAtCenter(
        target.mainEl,
        { ctrlKey: true },
        contentWindow
      );
      const pasted = PlacesTestUtils.waitForNotification(
        "bookmark-added",
        events => events.some(event => event.parentGuid === folder.guid)
      );
      EventUtils.synthesizeKey("v", { accelKey: true }, contentWindow);
      await pasted;
      const tree = await PlacesUtils.promiseBookmarksTree(folder.guid);
      Assert.equal(tree.children.length, 4, "Pasting creates another bookmark");
      Assert.equal(
        tree.children[3].uri,
        urls[0],
        "Sorted-view paste appends rather than inserting at a displayed position"
      );
      for (let i = 0; i < bookmarks.length; i++) {
        Assert.equal(
          tree.children[i].guid,
          bookmarks[i].guid,
          "Existing stored positions are preserved"
        );
      }
    }
  );
});

add_task(async function test_bookmark_columns_and_order_survive_reopening() {
  await withBookmarkMetadataFixture(
    async ({ component, contentWindow, folder, bookmarks, urls }) => {
      const settings = component.shadowRoot.querySelector(
        ".management-column-options"
      );
      settings.open = true;
      for (const field of [
        "lastVisitTime",
        "visitCount",
        "dateAdded",
        "lastModified",
      ]) {
        const checkbox = settings.querySelector(
          `[data-column="${field}"] input[type="checkbox"]`
        );
        checkbox.scrollIntoView({ block: "nearest" });
        EventUtils.synthesizeMouseAtCenter(checkbox, {}, contentWindow);
        await component.updateComplete;
      }
      const titleWidth = settings.querySelector(
        '[data-column="title"] input[type="number"]'
      );
      titleWidth.scrollIntoView({ block: "nearest" });
      titleWidth.value = "392";
      titleWidth.dispatchEvent(
        new contentWindow.Event("change", { bubbles: true })
      );
      await component.updateComplete;
      for (let step = 0; step < 2; step++) {
        const earlier = settings.querySelector(
          '[data-column="url"] button:first-of-type'
        );
        earlier.scrollIntoView({ block: "nearest" });
        EventUtils.synthesizeMouseAtCenter(earlier, {}, contentWindow);
        await component.updateComplete;
      }
      const fields = Array.from(
        component.columns.visibleColumns,
        column => column.field
      );
      Assert.equal(
        fields[0],
        "url",
        "Column order can change without moving bookmarks"
      );
      let row = await getBookmarkRow(component.bookmarkList, bookmarks[0]);
      await row.updateComplete;
      Assert.deepEqual(
        Array.from(
          row.shadowRoot.querySelectorAll("[data-field]"),
          cell => cell.dataset.field
        ),
        fields,
        "Nested rows expose the same visible columns in the chosen order"
      );
      const value = field =>
        row.shadowRoot
          .querySelector(`[data-field="${field}"] .management-cell-value`)
          .textContent.trim();
      Assert.equal(value("url"), urls[0], "Addresses retain the full path");
      Assert.equal(value("tags"), "metadata-c", "Tags are visible across rows");
      Assert.equal(
        value("visitCount"),
        "3",
        "Visit counts are visible across rows"
      );
      const date = row.shadowRoot.querySelector(
        '[data-field="dateAdded"] time'
      );
      Assert.equal(
        JSON.parse(date.dataset.l10nArgs).time,
        new Date(2024, 0, 3).getTime(),
        "Column dates retain the original timestamp"
      );
      const previous = component.bookmarks;
      component.shadowRoot.querySelector('[data-sort-field="url"]').click();
      await TestUtils.waitForCondition(
        () => component.bookmarks !== previous && component.sortKey === "url"
      );
      await component.onChangeSortDirection({
        target: { value: "descending" },
      });
      BookmarksTestUtils.close(window);
      const reopened = (await showBookmarks(window)).component;
      Assert.notEqual(
        reopened,
        component,
        "Reopening constructs another management view"
      );
      Assert.equal(reopened.sortKey, "url", "The sort field is restored");
      Assert.equal(reopened.sortDescending, true, "The direction is restored");
      Assert.deepEqual(
        Array.from(reopened.columns.visibleColumns, column => column.field),
        fields,
        "Column visibility and order are restored"
      );
      Assert.equal(
        reopened.columns.columns.find(column => column.field === "title").width,
        392,
        "The configured column width is restored"
      );
      row = await getBookmarkRow(reopened.bookmarkList, bookmarks[0]);
      await row.updateComplete;
      Assert.equal(
        row.managementItem.visitCount,
        3,
        "Reopening reloads the bookmark data"
      );
      const stored = await PlacesUtils.promiseBookmarksTree(folder.guid);
      Assert.deepEqual(
        stored.children.map(item => item.guid),
        bookmarks.map(item => item.guid),
        "Column changes and reopening preserve the stored positions"
      );
      const folderElement = await getBookmarkFolder(
        reopened.bookmarkList,
        folder
      );
      const count = folderElement.querySelector(
        'summary [data-field="visitCount"] .management-cell-value'
      );
      Assert.equal(
        count.textContent.trim(),
        "6",
        "Folder statistics sum the retained child visit counts"
      );
    }
  );
});

add_task(
  async function test_bookmark_metadata_refreshes_after_returning_to_view() {
    await withBookmarkMetadataFixture(
      async ({ component, bookmarks, urls }) => {
        await window.FirefoxViewHandler.getView("history");
        await PlacesUtils.history.insert({
          url: urls[1],
          visits: [{ date: new Date() }],
        });
        const view = await window.FirefoxViewHandler.getView("bookmarks");
        const resumed = await view.getTree();
        Assert.equal(
          resumed,
          component,
          "Changing management pages retains the bookmark tree"
        );
        const updatedBookmark = () =>
          resumed.bookmarks.children
            .find(item => item.guid === PlacesUtils.bookmarks.toolbarGuid)
            .children.flatMap(item => item.children || [])
            .find(item => item.guid === bookmarks[1].guid);
        await TestUtils.waitForCondition(
          () => updatedBookmark()?.visitCount === 2
        );
        Assert.equal(
          updatedBookmark().visitCount,
          2,
          "Returning loads visits recorded while the page was hidden"
        );
      }
    );
  }
);

add_task(async function test_bookmark_undo_redo_commands_and_focus() {
  const { PlacesTransactions } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesTransactions.sys.mjs"
  );
  let deletionEntry;
  const bookmark = await addBookmark({ title: "Undoable bookmark" });
  const { component } = await showBookmarks(window);
  const frame = component.documentGlobal;
  const focusToolbar = async () => {
    await component.updateComplete;
    await component.bookmarkList.updateComplete;
    const toolbar = await TestUtils.waitForCondition(() =>
      component.bookmarkList.shadowRoot.querySelector(
        `[data-guid="${PlacesUtils.bookmarks.toolbarGuid}"]`
      )
    );
    toolbar.focus();
  };
  const waitForBookmark = async present => {
    await TestUtils.waitForCondition(async () => {
      return (
        !!(await PlacesUtils.bookmarks.fetch(bookmark.guid)) === present &&
        component.bookmarks.children
          .find(item => item.guid === PlacesUtils.bookmarks.toolbarGuid)
          .children.some(item => item.guid === bookmark.guid) === present &&
        (present
          ? PlacesTransactions.topRedoEntry
          : PlacesTransactions.topUndoEntry) === deletionEntry
      );
    }, "The bookmark transaction updates storage");
  };
  try {
    let row = await getBookmarkRow(component.bookmarkList, bookmark);
    row.mainEl.focus();
    const previousUndoEntry = PlacesTransactions.topUndoEntry;
    const removed = PlacesTestUtils.waitForNotification("bookmark-removed");
    EventUtils.synthesizeKey("KEY_Delete", {}, frame);
    await removed;
    await TestUtils.waitForCondition(
      () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
      "Deletion finishes recording its undo transaction"
    );
    deletionEntry = PlacesTransactions.topUndoEntry;
    await waitForBookmark(false);
    await focusToolbar();
    const controller = frame.controllers.getControllerForCommand("cmd_undo");
    Assert.ok(
      controller?.isCommandEnabled("cmd_undo"),
      "Deletion can be undone"
    );
    Assert.equal(
      document.commandDispatcher.getControllerForCommand("cmd_undo"),
      controller,
      "The browser edit menu routes to the focused bookmark view"
    );
    window.goDoCommand("cmd_undo");
    await waitForBookmark(true);

    row = await getBookmarkRow(component.bookmarkList, bookmark);
    row.mainEl.focus();
    EventUtils.synthesizeKey("z", { accelKey: true, shiftKey: true }, frame);
    await waitForBookmark(false);
    await focusToolbar();
    EventUtils.synthesizeKey("z", { accelKey: true }, frame);
    await waitForBookmark(true);

    row = await getBookmarkRow(component.bookmarkList, bookmark);
    row.mainEl.focus();
    EventUtils.synthesizeKey("y", { accelKey: true }, frame);
    await waitForBookmark(false);
    await focusToolbar();
    window.goDoCommand("cmd_undo");
    await waitForBookmark(true);

    component.searchInput.focus();
    Assert.ok(
      !controller.supportsCommand("cmd_undo"),
      "Search text owns its editing commands"
    );
    Assert.ok(
      !controller.isCommandEnabled("cmd_redo"),
      "Bookmark redo is unavailable while editing search text"
    );
    component.remove();
    Assert.notEqual(
      frame.controllers.getControllerForCommand("cmd_undo"),
      controller,
      "Disconnect removes the bookmark transaction controller"
    );
  } finally {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  }
});

add_task(
  async function test_folder_copy_preserves_name_with_metadata_columns() {
    const folder = await addFolder("Folder name & metadata");
    const emptyFolder = await addFolder("Empty folder name");
    await addBookmark({ parentGuid: folder.guid });
    const originalColumns = Services.xulStore.getValue(
      "about:firefoxview",
      "bookmarks",
      "columns"
    );
    try {
      const { component } = await showBookmarks(window);
      component.columns.setVisible("visitCount", true);
      component.columns.setVisible("dateAdded", true);
      await component.updateComplete;
      for (const item of [folder, emptyFolder]) {
        const list = await getBookmarkList(
          component.bookmarkList,
          item.parentGuid
        );
        await list.updateComplete;
        await list.renderItemForGuid(item.guid);
        const node = await TestUtils.waitForCondition(() =>
          list.shadowRoot.querySelector(`[data-guid="${item.guid}"]`)
        );
        await activateContextMenuItem(
          node,
          "firefoxview-bookmarks-context-copy"
        );
        const clipboard = PlacesUIUtils.readBookmarkClipboard();
        Assert.equal(clipboard.validNodes.length, 1, "One folder is copied");
        Assert.equal(
          clipboard.validNodes[0].title,
          item.title,
          "The copied folder keeps its name without displayed metadata"
        );
      }
    } finally {
      BookmarksTestUtils.close(window);
      Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
      await PlacesUtils.bookmarks.remove([
        { guid: folder.guid },
        { guid: emptyFolder.guid },
      ]);
      if (originalColumns) {
        Services.xulStore.setValue(
          "about:firefoxview",
          "bookmarks",
          "columns",
          originalColumns
        );
      } else {
        Services.xulStore.removeValue(
          "about:firefoxview",
          "bookmarks",
          "columns"
        );
      }
    }
  }
);

add_task(async function test_protected_roots_reject_editing_commands() {
  const bookmark = await addBookmark({ title: "Protected root child" });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const menu = document.getElementById(component.contextMenuId);
    const list = component.bookmarkList;
    for (const root of list.tabItems.filter(item =>
      PlacesUtils.isRootItem(item.guid)
    )) {
      await list.renderItemForGuid(root.guid);
      const node = await TestUtils.waitForCondition(() =>
        list.shadowRoot.querySelector(`[data-guid="${root.guid}"]`)
      );
      await openAndWaitForContextMenu(menu, node);
      for (const command of ["edit-bookmark", "cut", "delete-bookmark"]) {
        Assert.ok(
          document.getElementById(`firefoxview-bookmarks-context-${command}`)
            .disabled,
          "Protected roots cannot be renamed, cut or deleted"
        );
      }
      const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
      menu.hidePopup();
      await hidden;
      node.focus();
      EventUtils.synthesizeKey("KEY_Delete", {}, contentWindow);
      Assert.ok(
        await PlacesUtils.bookmarks.fetch(root.guid),
        "Delete preserves the root"
      );
      Cc["@mozilla.org/widget/clipboardhelper;1"]
        .getService(Ci.nsIClipboardHelper)
        .copyString("root-cut-marker");
      EventUtils.synthesizeKey("x", { accelKey: true }, contentWindow);
      Assert.ok(!component.cutGuids.size, "Cut does not mark a protected root");
      const transferable = Cc[
        "@mozilla.org/widget/transferable;1"
      ].createInstance(Ci.nsITransferable);
      transferable.init(null);
      transferable.addDataFlavor(PlacesUtils.TYPE_PLAINTEXT);
      Services.clipboard.getData(
        transferable,
        Ci.nsIClipboard.kGlobalClipboard
      );
      const text = {};
      transferable.getTransferData(PlacesUtils.TYPE_PLAINTEXT, text);
      Assert.equal(
        text.value.QueryInterface(Ci.nsISupportsString).data,
        "root-cut-marker",
        "Rejected root cuts preserve the clipboard"
      );
    }
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(bookmark.guid),
      "Root editing attempts preserve descendant bookmarks"
    );
  } finally {
    BookmarksTestUtils.close(window);
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_folder_and_shortcut_insertion_targets() {
  const folder = await addFolder("Insertion target");
  await addBookmark({ parentGuid: folder.guid });
  const shortcut = await addBookmark({
    title: "Insertion shortcut",
    url: `place:parent=${folder.guid}`,
  });
  const source = await addBookmark({
    title: "Paste source",
    url: "https://example.com/folder-insertion-source",
  });
  const rootCreated = [];
  try {
    const { component } = await showBookmarks(window);
    const sourceRow = await getBookmarkRow(component.bookmarkList, source);
    await activateContextMenuItem(
      sourceRow.mainEl,
      "firefoxview-bookmarks-context-copy"
    );
    const toolbar = await PlacesUtils.bookmarks.fetch(
      PlacesUtils.bookmarks.toolbarGuid
    );
    for (const target of [folder, shortcut, toolbar]) {
      const parentGuid =
        target.guid === shortcut.guid ? folder.guid : target.guid;
      let element = await getBookmarkFolder(component.bookmarkList, target);
      let trigger = element.querySelector("summary") || element;
      const addedSeparator = PlacesTestUtils.waitForNotification(
        "bookmark-added",
        events =>
          events.some(
            event =>
              event.parentGuid === parentGuid &&
              event.itemType === PlacesUtils.bookmarks.TYPE_SEPARATOR
          )
      );
      await activateContextMenuItem(
        trigger,
        "firefoxview-bookmarks-context-add-separator"
      );
      const separator = (await addedSeparator).find(
        event =>
          event.parentGuid === parentGuid &&
          event.itemType === PlacesUtils.bookmarks.TYPE_SEPARATOR
      );
      if (parentGuid === toolbar.guid) {
        rootCreated.push({ guid: separator.guid });
      }
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(separator.guid)).parentGuid,
        parentGuid,
        "A separator is inserted inside the selected folder or shortcut target"
      );
      element = await getBookmarkFolder(component.bookmarkList, target);
      trigger = element.querySelector("summary") || element;
      const pasted = PlacesTestUtils.waitForNotification(
        "bookmark-added",
        events =>
          events.some(
            event =>
              event.parentGuid === parentGuid && event.url === source.url.href
          )
      );
      await activateContextMenuItem(
        trigger,
        "firefoxview-bookmarks-context-paste"
      );
      const copy = (await pasted).find(
        event =>
          event.parentGuid === parentGuid && event.url === source.url.href
      );
      if (parentGuid === toolbar.guid) {
        rootCreated.push({ guid: copy.guid });
      }
      Assert.notEqual(
        copy.guid,
        source.guid,
        "Paste creates a distinct bookmark"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(copy.guid)).parentGuid,
        parentGuid,
        "Paste uses the same concrete folder destination"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(shortcut.guid)).url.href,
        shortcut.url.href,
        "Insertion preserves the saved query bookmark"
      );
    }
  } finally {
    BookmarksTestUtils.close(window);
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    await PlacesUtils.bookmarks.remove([
      { guid: shortcut.guid },
      { guid: source.guid },
      { guid: folder.guid },
      ...rootCreated,
    ]);
  }
});

add_task(async function test_range_selection_and_selected_folder_descendants() {
  const parent = await addFolder("Mixed selection");
  const first = await addBookmark({
    parentGuid: parent.guid,
    title: "Range start",
  });
  const empty = await addFolder("Empty range folder", parent.guid);
  const separator = await PlacesUtils.bookmarks.insert({
    parentGuid: parent.guid,
    type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
  });
  const folder = await addFolder("Range folder", parent.guid);
  const child = await addBookmark({
    parentGuid: folder.guid,
    title: "Selected child",
  });
  const last = await addBookmark({
    parentGuid: parent.guid,
    title: "Range end",
  });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    await chooseBookmarkViewOrder(component, contentWindow, "none");
    const list = await getBookmarkList(component.bookmarkList, parent.guid);
    const firstRow = await getBookmarkRow(component.bookmarkList, first);
    const lastRow = await getBookmarkRow(component.bookmarkList, last);
    const selectedGuids = () =>
      component.treeView.getSelectedTabItems().map(item => item.guid);
    const waitForSelection = async expected => {
      await TestUtils.waitForCondition(
        () => JSON.stringify(selectedGuids()) === JSON.stringify(expected),
        "Selection follows the complete visible item range"
      );
      await list.requestVirtualListUpdate();
    };
    EventUtils.synthesizeMouseAtCenter(
      firstRow.mainEl,
      { accelKey: true },
      contentWindow
    );
    EventUtils.synthesizeMouseAtCenter(
      lastRow.mainEl,
      { shiftKey: true },
      contentWindow
    );
    await waitForSelection([
      first.guid,
      empty.guid,
      separator.guid,
      folder.guid,
      last.guid,
    ]);
    const separatorElement = list.shadowRoot.querySelector(
      `[data-guid="${separator.guid}"]`
    );
    Assert.equal(
      separatorElement.getAttribute("role"),
      "treeitem",
      "Separators participate in tree selection"
    );
    Assert.equal(
      separatorElement.getAttribute("aria-selected"),
      "true",
      "Separator selection is exposed to accessibility APIs"
    );
    await separatorElement.ownerDocument.l10n.translateFragment(
      separatorElement
    );
    Assert.ok(
      separatorElement.getAttribute("aria-label"),
      "The separator has an accessible name"
    );
    const folderElement = await getBookmarkFolder(
      component.bookmarkList,
      folder
    );
    const summary = folderElement.querySelector("summary");
    Assert.ok(!folderElement.open, "Range selection leaves folders collapsed");
    component.treeView.resetSelection();
    EventUtils.synthesizeMouseAtCenter(
      firstRow.mainEl,
      { accelKey: true },
      contentWindow
    );
    EventUtils.synthesizeMouseAtCenter(
      summary,
      { shiftKey: true },
      contentWindow
    );
    await waitForSelection([
      first.guid,
      empty.guid,
      separator.guid,
      folder.guid,
    ]);
    Assert.ok(
      !folderElement.open,
      "Shift-click selects a folder without expanding it"
    );
    component.treeView.resetSelection();
    summary.focus();
    EventUtils.synthesizeKey(" ", { accelKey: true }, contentWindow);
    EventUtils.synthesizeKey(
      "KEY_ArrowDown",
      { shiftKey: true },
      contentWindow
    );
    await waitForSelection([folder.guid, last.guid]);
    EventUtils.synthesizeKey("KEY_ArrowUp", { shiftKey: true }, contentWindow);
    await waitForSelection([folder.guid]);
    EventUtils.synthesizeKey("KEY_ArrowUp", { shiftKey: true }, contentWindow);
    await waitForSelection([separator.guid, folder.guid]);
    Assert.ok(
      !folderElement.open,
      "Keyboard range selection also leaves expansion unchanged"
    );

    component.treeView.resetSelection();
    const childRow = await getBookmarkRow(component.bookmarkList, child);
    await TestUtils.waitForCondition(() =>
      component.getNodesInOrder().some(node => node.item?.guid === child.guid)
    );
    EventUtils.synthesizeMouseAtCenter(
      firstRow.mainEl,
      { accelKey: true },
      contentWindow
    );
    EventUtils.synthesizeMouseAtCenter(
      lastRow.mainEl,
      { shiftKey: true },
      contentWindow
    );
    await waitForSelection([
      first.guid,
      empty.guid,
      separator.guid,
      folder.guid,
      child.guid,
      last.guid,
    ]);
    component.treeView.resetSelection();
    EventUtils.synthesizeMouseAtCenter(
      summary,
      { accelKey: true },
      contentWindow
    );
    EventUtils.synthesizeMouseAtCenter(
      childRow.mainEl,
      { accelKey: true },
      contentWindow
    );
    await TestUtils.waitForCondition(() => selectedGuids().length === 2);
    Assert.deepEqual(
      component
        .getTransferItems(component.treeView.getSelectedTabItems())
        .map(item => item.bookmarkGuid),
      [folder.guid],
      "Selecting a folder and its descendant transfers only the owning folder"
    );
    await activateContextMenuItem(
      summary,
      "firefoxview-bookmarks-context-copy"
    );
    const clipboard = PlacesUIUtils.readBookmarkClipboard();
    Assert.equal(
      clipboard.validNodes.length,
      1,
      "Clipboard contains one folder payload"
    );
    Assert.equal(
      clipboard.validNodes[0].itemGuid,
      folder.guid,
      "Clipboard preserves the selected folder identity"
    );
    const removed = PlacesTestUtils.waitForNotification(
      "bookmark-removed",
      events => events.some(event => event.guid === folder.guid)
    );
    await activateContextMenuItem(
      summary,
      "firefoxview-bookmarks-context-delete-bookmark"
    );
    await removed;
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(folder.guid),
      null,
      "The selected folder is deleted"
    );
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(child.guid),
      null,
      "Its selected descendant is removed once with its parent"
    );
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(empty.guid),
      "Unselected neighboring folders are preserved"
    );
  } finally {
    BookmarksTestUtils.close(window);
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    await PlacesUtils.bookmarks.remove(parent.guid);
  }
});

add_task(async function test_standard_edit_commands_use_the_focused_list() {
  const parent = await addFolder("Edit command source");
  const destination = await addFolder("Edit command destination");
  const first = await addBookmark({
    parentGuid: parent.guid,
    title: "First command item",
  });
  const second = await addBookmark({
    parentGuid: parent.guid,
    title: "Second command item",
  });
  const alias = await addBookmark({
    title: "Command folder shortcut",
    url: `place:parent=${parent.guid}`,
  });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    await chooseBookmarkViewOrder(component, contentWindow, "none");
    const aliasElement = await getBookmarkFolder(component.bookmarkList, alias);
    await BookmarksTestUtils.openFolder(aliasElement);
    const aliasList = aliasElement.querySelector("bookmark-list");
    const aliasRow = await BookmarksTestUtils.findBookmarkItemByGuid(
      aliasList,
      "rowEls",
      first.guid
    );
    const firstRow = await getBookmarkRow(component.bookmarkList, first);
    firstRow.mainEl.focus();
    const controller =
      document.commandDispatcher.getControllerForCommand("cmd_copy");
    Assert.ok(
      controller?.isCommandEnabled("cmd_copy"),
      "The standard Copy command belongs to the focused tree"
    );
    window.goDoCommand("cmd_selectAll");
    await TestUtils.waitForCondition(
      () => component.treeView.getSelectedTabItems().length === 2
    );
    Assert.deepEqual(
      component.treeView.getSelectedTabItems().map(item => item.guid),
      [first.guid, second.guid],
      "Select All stays within the focused folder list"
    );
    aliasRow.mainEl.focus();
    window.goDoCommand("cmd_copy");
    let clipboard = PlacesUIUtils.readBookmarkClipboard();
    Assert.deepEqual(
      clipboard.validNodes.map(item => item.itemGuid),
      [first.guid],
      "Copy ignores another list's selection even when it includes the same bookmark GUID"
    );
    await activateContextMenuItem(
      aliasRow.mainEl,
      "firefoxview-bookmarks-context-copy"
    );
    clipboard = PlacesUIUtils.readBookmarkClipboard();
    Assert.deepEqual(
      clipboard.validNodes.map(item => item.itemGuid),
      [first.guid],
      "The context menu applies the same list ownership boundary"
    );
    firstRow.mainEl.focus();
    window.goDoCommand("cmd_cut");
    Assert.equal(
      component.cutGuids.size,
      2,
      "Cut uses the focused list's selection"
    );
    Assert.ok(
      PlacesUIUtils.readBookmarkClipboard().isCut,
      "Cut retains the native clipboard action identity"
    );
    const toolbarList = await getBookmarkList(
      component.bookmarkList,
      destination.parentGuid
    );
    await toolbarList.renderItemForGuid(destination.guid);
    const target = await TestUtils.waitForCondition(() =>
      toolbarList.shadowRoot.querySelector(`[data-guid="${destination.guid}"]`)
    );
    target.focus();
    Assert.ok(
      controller.isCommandEnabled("cmd_paste"),
      "An empty real folder accepts standard Paste"
    );
    window.goDoCommand("cmd_paste");
    await TestUtils.waitForCondition(
      async () =>
        (await PlacesUtils.bookmarks.fetch(first.guid)).parentGuid ===
          destination.guid &&
        (await PlacesUtils.bookmarks.fetch(second.guid)).parentGuid ===
          destination.guid
    );
    await TestUtils.waitForCondition(() => !component.cutGuids.size);
    const moved = await PlacesUtils.bookmarks.fetch(first.guid);
    const movedRow = await getBookmarkRow(component.bookmarkList, moved);
    movedRow.mainEl.focus();
    const removed = PlacesTestUtils.waitForNotification(
      "bookmark-removed",
      events => events.some(event => event.guid === first.guid)
    );
    window.goDoCommand("cmd_delete");
    await removed;
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(first.guid),
      null,
      "The standard Delete command removes its current target"
    );
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(second.guid),
      "Delete preserves the unselected neighbor"
    );
    component.searchInput.focus();
    for (const command of [
      "cmd_cut",
      "cmd_copy",
      "cmd_paste",
      "cmd_delete",
      "cmd_selectAll",
    ]) {
      Assert.ok(
        !controller.supportsCommand(command),
        "Search text keeps ownership of its editing commands"
      );
    }
    const frame = contentWindow;
    component.remove();
    Assert.notEqual(
      frame.controllers.getControllerForCommand("cmd_copy"),
      controller,
      "Disconnect removes the standard edit command controller"
    );
  } finally {
    BookmarksTestUtils.close(window);
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    await PlacesUtils.bookmarks.remove([
      { guid: alias.guid },
      { guid: parent.guid },
      { guid: destination.guid },
    ]);
  }
});
