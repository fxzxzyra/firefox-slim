/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { showBookmarks, openFolder, openToolbarFolder } = BookmarksTestUtils;

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  });
});

/**
 * Creates a Recently Bookmarked query and a Recent Tags query with one tag.
 *
 * @param {string} url - The URL used for the query result.
 * @param {string} tag - The tag used for the tags-root query.
 * @returns {object} The created bookmarks for use and cleanup.
 */
async function createSmartBookmarks(url, tag) {
  // "Recently Bookmarked" style smart bookmark.
  const recentBookmark = await addBookmark({ title: "Recent Page", url });
  const recentSmart = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Recently Bookmarked",
    url: "place:queryType=1&sort=12&maxResults=10&excludeQueries=1&excludeItemIfParentHasAnnotation=livemark%2FfeedURI",
  });

  // "Recent Tags" style smart bookmark with one bookmark tagged so the
  // RESULTS_AS_TAGS_ROOT query yields a tag container.
  await PlacesUtils.tagging.tagURI(Services.io.newURI(url), [tag]);
  const tagsSmart = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Recent Tags",
    url: `place:type=${Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT}&sort=1&maxResults=10`,
  });
  return { recentBookmark, recentSmart, tagsSmart };
}

/**
 * Removes the smart-bookmark fixture created by createSmartBookmarks().
 *
 * @param {object} smartBookmarks - The fixture returned by createSmartBookmarks().
 * @param {object} smartBookmarks.recentBookmark - The regular tagged bookmark.
 * @param {object} smartBookmarks.recentSmart - The Recently Bookmarked query.
 * @param {object} smartBookmarks.tagsSmart - The Recent Tags query.
 * @param {string} url - The URL to untag.
 * @param {string} tag - The tag to remove.
 */
async function removeSmartBookmarks(
  { recentBookmark, recentSmart, tagsSmart },
  url,
  tag
) {
  await PlacesUtils.tagging.untagURI(Services.io.newURI(url), [tag]);
  await PlacesUtils.bookmarks.remove(tagsSmart.guid);
  await PlacesUtils.bookmarks.remove(recentSmart.guid);
  await PlacesUtils.bookmarks.remove(recentBookmark.guid);
}

add_task(async function test_bookmarks_smart_bookmark_renders_as_folder() {
  const url = "https://example.com/recent-smart";
  const tag = "regression-tag";
  const smartBookmarks = await createSmartBookmarks(url, tag);
  const { recentSmart, tagsSmart } = smartBookmarks;

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  const toolbarList = toolbarDetails.querySelector("bookmark-list");

  await BrowserTestUtils.waitForMutationCondition(
    toolbarList.shadowRoot,
    { childList: true, subtree: true },
    () =>
      [...toolbarList.folderEls].some(
        d => d.guid === recentSmart.guid || d.guid === tagsSmart.guid
      )
  );

  const recentFolder = [...toolbarList.folderEls].find(
    d => d.guid === recentSmart.guid
  );
  ok(recentFolder, "Recently Bookmarked renders as a folder.");
  Assert.equal(
    recentFolder.dataset.folderKind,
    "place-container",
    "Recently Bookmarked has the place-container folder kind."
  );

  const tagsFolder = [...toolbarList.folderEls].find(
    d => d.guid === tagsSmart.guid
  );
  ok(tagsFolder, "Recent Tags renders as a folder.");
  Assert.equal(
    tagsFolder.dataset.folderKind,
    "tags-root",
    "Recent Tags has the tags-root folder kind."
  );

  await openFolder(tagsFolder);

  const tagsList = tagsFolder.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    tagsList.shadowRoot,
    { childList: true, subtree: true },
    () => [...tagsList.folderEls].length
  );

  const tagContainers = [...tagsList.folderEls];
  Assert.greater(
    tagContainers.length,
    0,
    "Recent Tags renders each tag as a child folder."
  );
  ok(
    tagContainers.every(d => d.dataset.folderKind === "tag-container"),
    "Tag containers under Recent Tags are marked with the tag-container kind."
  );

  await removeSmartBookmarks(smartBookmarks, url, tag);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_smart_bookmark_uses_bookmark_guid() {
  // A folder-shortcut smart bookmark expands into the contents of a folder.
  // The expanded children must carry the bookmark guid (b.guid), not the page
  // guid (h.guid), otherwise selecting/editing/removing them targets the wrong
  // item.
  const folder = await addFolder("Shortcut Target");
  const innerBookmark = await addBookmark({
    title: "Inner Page",
    url: "https://example.com/inner-shortcut",
    parentGuid: folder.guid,
  });
  const { guid: pageGuid } = await PlacesUtils.history.fetch(
    "https://example.com/inner-shortcut"
  );
  Assert.notEqual(
    pageGuid,
    innerBookmark.guid,
    "Sanity check: page guid and bookmark guid differ."
  );

  const shortcut = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Folder Shortcut",
    url: `place:parent=${folder.guid}`,
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  const toolbarList = toolbarDetails.querySelector("bookmark-list");

  await BrowserTestUtils.waitForMutationCondition(
    toolbarList.shadowRoot,
    { childList: true, subtree: true },
    () => [...toolbarList.folderEls].some(d => d.guid === shortcut.guid)
  );

  const shortcutFolder = [...toolbarList.folderEls].find(
    d => d.guid === shortcut.guid
  );
  ok(shortcutFolder, "Folder shortcut renders as a folder.");

  if (!shortcutFolder.open) {
    shortcutFolder.querySelector("summary").click();
    await BrowserTestUtils.waitForMutationCondition(
      shortcutFolder,
      { attributes: true },
      () => shortcutFolder.open
    );
  }

  const shortcutList = shortcutFolder.querySelector("bookmark-list");
  const innerRow = await BrowserTestUtils.waitForMutationCondition(
    shortcutList.shadowRoot,
    { childList: true, subtree: true },
    () => [...shortcutList.rowEls].find(row => row.title === "Inner Page")
  );
  ok(innerRow, "The folder's bookmark is visible inside the shortcut.");
  Assert.equal(
    innerRow.guid,
    innerBookmark.guid,
    "Expanded child carries the bookmark guid, not the page guid."
  );

  await PlacesUtils.bookmarks.remove(shortcut.guid);
  await PlacesUtils.bookmarks.remove(innerBookmark.guid);
  await PlacesUtils.bookmarks.remove(folder.guid);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_folder_shortcut_uses_folder_icon() {
  // A shortcut to a plain folder should render with a plain folder icon,
  // not the tag-container icon (bug 2047956).
  const folder = await addFolder("Icon Shortcut Target");
  const innerBookmark = await addBookmark({
    title: "Inner Page",
    url: "https://example.com/folder-shortcut-icon-inner",
    parentGuid: folder.guid,
  });
  const folderShortcut = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Folder Shortcut Icon Test",
    url: `place:parent=${folder.guid}`,
  });
  // A shortcut to an actual tag container should still render with the
  // tag-container icon.
  const taggedBookmark = await addBookmark({
    title: "Tagged Page",
    url: "https://example.com/folder-shortcut-icon-test",
  });
  await PlacesUtils.tagging.tagURI(
    Services.io.newURI("https://example.com/folder-shortcut-icon-test"),
    ["icon-test-tag"]
  );
  const tagShortcut = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Tag Shortcut Icon Test",
    url: "place:tag=icon-test-tag",
  });

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;
  const toolbarDetails = await openToolbarFolder(tabList);
  const toolbarList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    toolbarList.shadowRoot,
    { childList: true, subtree: true },
    () =>
      [...toolbarList.folderEls].some(d => d.guid === folderShortcut.guid) &&
      [...toolbarList.folderEls].some(d => d.guid === tagShortcut.guid)
  );

  const folderShortcutEl = [...toolbarList.folderEls].find(
    d => d.guid === folderShortcut.guid
  );
  ok(folderShortcutEl, "Folder shortcut renders as a folder.");
  Assert.equal(
    folderShortcutEl.dataset.folderKind,
    "place-container",
    "Folder shortcut has the place-container folder kind, not tag-container."
  );

  const tagShortcutEl = [...toolbarList.folderEls].find(
    d => d.guid === tagShortcut.guid
  );
  ok(tagShortcutEl, "Tag shortcut renders as a folder.");
  Assert.equal(
    tagShortcutEl.dataset.folderKind,
    "tag-container",
    "Tag shortcut still has the tag-container folder kind."
  );

  await PlacesUtils.tagging.untagURI(
    Services.io.newURI("https://example.com/folder-shortcut-icon-test"),
    ["icon-test-tag"]
  );
  await PlacesUtils.bookmarks.remove(tagShortcut.guid);
  await PlacesUtils.bookmarks.remove(taggedBookmark.guid);
  await PlacesUtils.bookmarks.remove(folderShortcut.guid);
  await PlacesUtils.bookmarks.remove(innerBookmark.guid);
  await PlacesUtils.bookmarks.remove(folder.guid);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_search_skips_smart_bookmark_results() {
  const url = "https://example.com/recent-smart-search";
  const tag = "regression-tag-search";
  const smartBookmarks = await createSmartBookmarks(url, tag);
  const { recentBookmark } = smartBookmarks;
  const folder = await addFolder("Search Shortcut Target");
  const innerBookmark = await addBookmark({
    title: "Recent Page Shortcut Child",
    url: "https://example.com/recent-smart-search-inner",
    parentGuid: folder.guid,
  });
  const shortcut = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Search Folder Shortcut",
    url: `place:parent=${folder.guid}`,
  });

  const { component, contentWindow } = await showBookmarks(window);
  EventUtils.synthesizeMouseAtCenter(component.searchInput, {}, contentWindow);
  EventUtils.sendString("Recent Page", contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    component.shadowRoot,
    { childList: true, subtree: true },
    () => component.searchResults?.length > 0
  );

  Assert.deepEqual(
    component.searchResults.map(result => result.guid).sort(),
    [recentBookmark.guid, innerBookmark.guid].sort(),
    "Each bookmark appears once, without copies from smart bookmarks."
  );

  await PlacesUtils.bookmarks.remove(shortcut.guid);
  await PlacesUtils.bookmarks.remove(innerBookmark.guid);
  await PlacesUtils.bookmarks.remove(folder.guid);
  await removeSmartBookmarks(smartBookmarks, url, tag);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_smart_bookmark_drag_disabled() {
  const url = "https://example.com/recent-smart-drag";
  const tag = "regression-tag-drag";
  const smartBookmarks = await createSmartBookmarks(url, tag);
  const { recentSmart, tagsSmart } = smartBookmarks;

  // A regular bookmark used as the drag source for the drop-into attempts.
  const dragSource = await addBookmark({
    title: "Drag Source For Smart",
    url: "https://example.com/drag-source-smart",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  const toolbarList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    toolbarList.shadowRoot,
    { childList: true, subtree: true },
    () =>
      [...toolbarList.folderEls].some(d => d.guid === recentSmart.guid) &&
      [...toolbarList.folderEls].some(d => d.guid === tagsSmart.guid) &&
      [...toolbarList.rowEls].some(r => r.guid === dragSource.guid)
  );

  const dispatchDragStart = el => {
    const event = new contentWindow.DragEvent("dragstart", {
      bubbles: true,
      cancelable: true,
      composed: true,
      dataTransfer: new contentWindow.DataTransfer(),
    });
    el.dispatchEvent(event);
    return event;
  };

  info("A regular bookmark row can still be dragged.");
  const sourceRow = [...toolbarList.rowEls].find(
    r => r.guid === dragSource.guid
  );
  ok(
    !dispatchDragStart(sourceRow).defaultPrevented,
    "dragstart is allowed for a regular bookmark."
  );

  info("Items within Recently Bookmarked cannot be dragged.");
  const recentFolder = [...toolbarList.folderEls].find(
    d => d.guid === recentSmart.guid
  );
  await openFolder(recentFolder);
  const recentList = recentFolder.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    recentList.shadowRoot,
    { childList: true, subtree: true },
    () => [...recentList.rowEls].length
  );
  ok(recentList.readOnly, "Recently Bookmarked contents are read-only.");
  const recentChildRow = [...recentList.rowEls][0];
  ok(
    dispatchDragStart(recentChildRow).defaultPrevented,
    "dragstart is blocked for an item within Recently Bookmarked."
  );

  info("Dropping onto Recently Bookmarked does not move the bookmark into it.");
  const recentSummary = recentFolder.querySelector("summary");
  const recentRect = recentSummary.getBoundingClientRect();
  EventUtils.synthesizeDrop(
    sourceRow,
    recentSummary,
    null,
    "move",
    contentWindow,
    contentWindow,
    {
      clientX: recentRect.left + recentRect.width / 2,
      clientY: recentRect.top + recentRect.height * 0.5,
      _domDispatchOnly: true,
    }
  );
  let sourceInfo = await PlacesUtils.bookmarks.fetch(dragSource.guid);
  Assert.equal(
    sourceInfo.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "Bookmark is not moved into the Recently Bookmarked query folder."
  );

  info("Tag subfolders within Recent Tags cannot be dragged.");
  const tagsFolder = [...toolbarList.folderEls].find(
    d => d.guid === tagsSmart.guid
  );
  await openFolder(tagsFolder);
  const tagsList = tagsFolder.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    tagsList.shadowRoot,
    { childList: true, subtree: true },
    () => [...tagsList.folderEls].length
  );
  ok(tagsList.readOnly, "Recent Tags contents are read-only.");
  const tagContainer = [...tagsList.folderEls][0];
  ok(
    dispatchDragStart(tagContainer.querySelector("summary")).defaultPrevented,
    "dragstart is blocked for a tag subfolder within Recent Tags."
  );

  info("Dropping onto Recent Tags does not move the bookmark into it.");
  const tagsSummary = tagsFolder.querySelector("summary");
  const tagsRect = tagsSummary.getBoundingClientRect();
  EventUtils.synthesizeDrop(
    sourceRow,
    tagsSummary,
    null,
    "move",
    contentWindow,
    contentWindow,
    {
      clientX: tagsRect.left + tagsRect.width / 2,
      clientY: tagsRect.top + tagsRect.height * 0.5,
      _domDispatchOnly: true,
    }
  );
  sourceInfo = await PlacesUtils.bookmarks.fetch(dragSource.guid);
  Assert.equal(
    sourceInfo.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "Bookmark is not moved into the Recent Tags query folder."
  );

  await removeSmartBookmarks(smartBookmarks, url, tag);
  await PlacesUtils.bookmarks.remove(dragSource.guid);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_smart_bookmark_context_menu() {
  const url = "https://example.com/recent-smart-menu";
  const tag = "regression-tag-menu";
  const smartBookmarks = await createSmartBookmarks(url, tag);
  const { recentSmart, tagsSmart } = smartBookmarks;

  const { component } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  const toolbarList = toolbarDetails.querySelector("bookmark-list");

  await BrowserTestUtils.waitForMutationCondition(
    toolbarList.shadowRoot,
    { childList: true, subtree: true },
    () =>
      [...toolbarList.folderEls].some(d => d.guid === recentSmart.guid) &&
      [...toolbarList.folderEls].some(d => d.guid === tagsSmart.guid)
  );

  const contextMenu = document.getElementById(
    "firefoxview-bookmarks-context-menu"
  );
  const item = id => document.getElementById(id);
  const hideMenu = async () => {
    const promiseHidden = BrowserTestUtils.waitForPopupEvent(
      contextMenu,
      "hidden"
    );
    contextMenu.hidePopup();
    await promiseHidden;
  };

  info(
    "Context menu on a place-container smart bookmark (Recently Bookmarked)."
  );
  const recentFolder = [...toolbarList.folderEls].find(
    d => d.guid === recentSmart.guid
  );
  await openAndWaitForContextMenu(
    contextMenu,
    recentFolder.querySelector("summary"),
    () => {}
  );

  ok(
    !item("firefoxview-bookmarks-context-open-all-bookmarks").hidden,
    "Open all is visible for a place-container smart bookmark."
  );
  ok(
    !item("firefoxview-bookmarks-context-open-all-bookmarks").disabled,
    "Open all is enabled for a non-empty place-container smart bookmark."
  );
  ok(
    !item("firefoxview-bookmarks-context-edit-bookmark").hidden,
    "Edit is visible for a place-container smart bookmark."
  );
  ok(
    !item("firefoxview-bookmarks-context-edit-bookmark").disabled,
    "A saved query bookmark can be edited independently of its results."
  );
  ok(
    !item("firefoxview-bookmarks-context-delete-bookmark").hidden,
    "Delete is visible for a place-container smart bookmark."
  );
  ok(
    !item("firefoxview-bookmarks-context-cut").hidden,
    "Cut is visible for a place-container smart bookmark."
  );
  for (const id of [
    "firefoxview-bookmarks-context-sort-by-name",
    "firefoxview-bookmarks-context-show-in-folder",
    "firefoxview-bookmarks-context-copy-link",
    "firefoxview-bookmarks-context-paste",
    "firefoxview-bookmarks-context-add-bookmark",
    "firefoxview-bookmarks-context-add-folder",
    "firefoxview-bookmarks-context-add-separator",
  ]) {
    ok(item(id).hidden, `${id} is hidden for a smart bookmark.`);
  }
  await hideMenu();

  info("Context menu on a tags-root smart bookmark (Recent Tags).");
  const tagsFolder = [...toolbarList.folderEls].find(
    d => d.guid === tagsSmart.guid
  );
  await openAndWaitForContextMenu(
    contextMenu,
    tagsFolder.querySelector("summary"),
    () => {}
  );
  ok(
    !item("firefoxview-bookmarks-context-open-all-bookmarks").hidden,
    "Open all is visible for a tags-root smart bookmark."
  );
  ok(
    item("firefoxview-bookmarks-context-open-all-bookmarks").disabled,
    "Open all is disabled for a tags-root smart bookmark."
  );
  ok(
    !item("firefoxview-bookmarks-context-edit-bookmark").disabled,
    "The saved tags-root query remains an editable bookmark."
  );
  await hideMenu();

  info("Context menu on a tag container (a child tag under Recent Tags).");
  await openFolder(tagsFolder);
  const tagsList = tagsFolder.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    tagsList.shadowRoot,
    { childList: true, subtree: true },
    () => [...tagsList.folderEls].length
  );
  const tagContainer = [...tagsList.folderEls][0];
  await openAndWaitForContextMenu(
    contextMenu,
    tagContainer.querySelector("summary"),
    () => {}
  );
  ok(
    !item("firefoxview-bookmarks-context-edit-bookmark").disabled,
    "Edit is enabled for a tag container."
  );
  ok(
    item("firefoxview-bookmarks-context-cut").hidden,
    "Cut is hidden for a tag container."
  );
  await hideMenu();

  tagContainer.querySelector("summary").focus();
  window.goDoCommand("cmd_delete");
  await TestUtils.waitForCondition(
    () =>
      !PlacesUtils.tagging.getTagsForURI(Services.io.newURI(url)).includes(tag),
    "Deleting a virtual tag removes its membership"
  );
  Assert.ok(
    await PlacesUtils.bookmarks.fetch(smartBookmarks.recentBookmark.guid),
    "Removing a tag preserves the underlying bookmark"
  );
  Assert.ok(
    await PlacesUtils.bookmarks.fetch(tagsSmart.guid),
    "Removing a virtual tag preserves the saved tags query"
  );

  await removeSmartBookmarks(smartBookmarks, url, tag);
  BookmarksTestUtils.close(window);
});

add_task(async function test_history_query_results_copy_as_links() {
  const { PlacesTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/PlacesTestUtils.sys.mjs"
  );
  const url = "https://query-identity.example.com/history-result";
  await PlacesTestUtils.addVisits(url);
  const original = await addBookmark({ url });
  const query = PlacesUtils.history.getNewQuery();
  query.domain = "query-identity.example.com";
  query.domainIsHost = true;
  const options = PlacesUtils.history.getNewQueryOptions();
  const savedQuery = await addBookmark({
    title: "History query fixture",
    url: PlacesUtils.history.queryToQueryString(query, options),
  });
  const destination = await addFolder("History link destination");
  await addBookmark({ parentGuid: destination.guid });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const folder = await getBookmarkFolder(component.bookmarkList, savedQuery);
    await openFolder(folder);
    const list = folder.querySelector("bookmark-list");
    const row = await BrowserTestUtils.waitForMutationCondition(
      list.shadowRoot,
      { childList: true, subtree: true },
      () => [...list.rowEls].find(item => item.url === url)
    );
    const menu = document.getElementById(component.contextMenuId);
    await openAndWaitForContextMenu(menu, row.mainEl);
    for (const action of ["edit-bookmark", "delete-bookmark", "cut"]) {
      Assert.ok(
        document.getElementById(`firefoxview-bookmarks-context-${action}`)
          .disabled,
        "A history result cannot be modified as a bookmark"
      );
    }
    const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
    menu.activateItem(
      document.getElementById("firefoxview-bookmarks-context-copy")
    );
    await hidden;

    const xferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
      Ci.nsITransferable
    );
    xferable.init(null);
    xferable.addDataFlavor(PlacesUtils.TYPE_X_MOZ_PLACE);
    Services.clipboard.getData(xferable, Ci.nsIClipboard.kGlobalClipboard);
    const data = {};
    xferable.getTransferData(PlacesUtils.TYPE_X_MOZ_PLACE, data);
    const copied = JSON.parse(
      data.value.QueryInterface(Ci.nsISupportsString).data
    );
    Assert.equal(copied.uri, url, "Copy preserves the history result's URL");
    Assert.ok(
      !copied.itemGuid,
      "A copied history link carries no bookmark identity"
    );

    row.focus();
    EventUtils.synthesizeKey("KEY_Delete", {}, contentWindow);
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(original.guid),
      "Delete on a history result preserves the bookmark for the same URL"
    );
    Assert.ok(
      await PlacesUtils.history.fetch(url),
      "Delete on a history result preserves the history entry"
    );

    const destinationFolder = await getBookmarkFolder(
      component.bookmarkList,
      destination
    );
    const added = PlacesTestUtils.waitForNotification(
      "bookmark-added",
      events =>
        events.some(
          event => event.parentGuid === destination.guid && event.url === url
        )
    );
    await activateContextMenuItem(
      destinationFolder.querySelector("summary"),
      "firefoxview-bookmarks-context-paste"
    );
    const events = await added;
    const pastedGuid = events.find(
      event => event.parentGuid === destination.guid && event.url === url
    ).guid;
    Assert.notEqual(
      pastedGuid,
      original.guid,
      "Pasting the history link creates a new bookmark"
    );
  } finally {
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: savedQuery.guid },
      { guid: original.guid },
      { guid: destination.guid },
    ]);
    await PlacesUtils.history.remove(url);
  }
});

add_task(
  async function test_saved_query_opens_results_and_removes_only_query() {
    const { PlacesTestUtils } = ChromeUtils.importESModule(
      "resource://testing-common/PlacesTestUtils.sys.mjs"
    );
    const bookmark = await addBookmark({
      title: "saved-query-result-fixture",
      url: "https://example.com/saved-query-result",
    });
    const query = PlacesUtils.history.getNewQuery();
    query.searchTerms = bookmark.title;
    const options = PlacesUtils.history.getNewQueryOptions();
    options.queryType = options.QUERY_TYPE_BOOKMARKS;
    const savedQuery = await addBookmark({
      title: "Saved query fixture",
      url: PlacesUtils.history.queryToQueryString(query, options),
    });
    let openedTab;
    try {
      const { component } = await showBookmarks(window);
      const folder = await getBookmarkFolder(
        component.bookmarkList,
        savedQuery
      );
      const newTab = BrowserTestUtils.waitForNewTab(
        gBrowser,
        bookmark.url.href
      );
      await activateContextMenuItem(
        folder.querySelector("summary"),
        "firefoxview-bookmarks-context-open-all-bookmarks"
      );
      openedTab = await newTab;
      Assert.ok(openedTab, "Open All opens the saved query's result");
      const menu = document.getElementById(component.contextMenuId);
      await openAndWaitForContextMenu(menu, folder.querySelector("summary"));
      Assert.ok(
        !document.getElementById("firefoxview-bookmarks-context-edit-bookmark")
          .disabled,
        "The saved query itself remains editable"
      );
      Assert.ok(
        !document.getElementById(
          "firefoxview-bookmarks-context-delete-bookmark"
        ).disabled,
        "The saved query itself can be removed"
      );
      const removed = PlacesTestUtils.waitForNotification(
        "bookmark-removed",
        events => events.some(event => event.guid === savedQuery.guid)
      );
      const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
      menu.activateItem(
        document.getElementById("firefoxview-bookmarks-context-delete-bookmark")
      );
      await hidden;
      await removed;
      Assert.equal(
        await PlacesUtils.bookmarks.fetch(savedQuery.guid),
        null,
        "Removing the query removes its bookmark"
      );
      Assert.ok(
        await PlacesUtils.bookmarks.fetch(bookmark.guid),
        "Removing the saved query preserves its result bookmarks"
      );
    } finally {
      if (openedTab) {
        BrowserTestUtils.removeTab(openedTab);
      }
      BookmarksTestUtils.close(window);
      if (await PlacesUtils.bookmarks.fetch(savedQuery.guid)) {
        await PlacesUtils.bookmarks.remove(savedQuery.guid);
      }
      await PlacesUtils.bookmarks.remove(bookmark.guid);
    }
  }
);

add_task(
  async function test_folder_queries_preserve_hierarchy_and_break_cycles() {
    const folder = await addFolder("Query hierarchy");
    const nested = await PlacesUtils.bookmarks.insert({
      parentGuid: folder.guid,
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      title: "Nested folder",
    });
    const leaf = await addBookmark({ parentGuid: nested.guid });
    const separator = await PlacesUtils.bookmarks.insert({
      parentGuid: folder.guid,
      type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
    });
    const cycle = await PlacesUtils.bookmarks.insert({
      parentGuid: nested.guid,
      title: "Back to ancestor",
      url: `place:parent=${folder.guid}`,
    });
    const shortcut = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      title: "Hierarchical query",
      url: `place:parent=${folder.guid}`,
    });
    try {
      const { component } = await showBookmarks(window);
      const toolbar = await openToolbarFolder(component.bookmarkList);
      const toolbarList = toolbar.querySelector("bookmark-list");
      const shortcutElement = await BookmarksTestUtils.findBookmarkItemByGuid(
        toolbarList,
        "folderEls",
        shortcut.guid
      );
      await openFolder(shortcutElement);
      const shortcutList = shortcutElement.querySelector("bookmark-list");
      await TestUtils.waitForCondition(
        () => shortcutList.tabItems.length === 2
      );
      Assert.deepEqual(
        shortcutList.tabItems.map(item => item.guid),
        [nested.guid, separator.guid],
        "A saved folder query preserves physical folders, separators and their order"
      );
      const nestedElement = await BookmarksTestUtils.findBookmarkItemByGuid(
        shortcutList,
        "folderEls",
        nested.guid
      );
      Assert.ok(
        shortcutList.shadowRoot.querySelector(
          `[data-guid="${separator.guid}"]`
        ),
        "The query's separator is rendered"
      );
      await openFolder(nestedElement);
      const nestedList = nestedElement.querySelector("bookmark-list");
      await BookmarksTestUtils.findBookmarkItemByGuid(
        nestedList,
        "rowEls",
        leaf.guid
      );
      Assert.deepEqual(
        nestedList.tabItems.map(item => item.guid),
        [leaf.guid, cycle.guid],
        "Nested bookmarks and saved queries remain in the folder"
      );
      const cycleNode = nestedList.tabItems.find(
        item => item.guid === cycle.guid
      );
      Assert.deepEqual(
        cycleNode.children,
        [],
        "An ancestor query does not expand recursively"
      );
      Assert.equal(
        cycleNode.bookmarkGuid,
        cycle.guid,
        "The cyclic query remains an editable bookmark"
      );
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove([
        { guid: shortcut.guid },
        { guid: folder.guid },
      ]);
    }
  }
);

add_task(async function test_folder_query_preserves_requested_sorting() {
  const folder = await addFolder("Sorted folder query");
  const last = await addBookmark({ parentGuid: folder.guid, title: "Zulu" });
  const first = await addBookmark({ parentGuid: folder.guid, title: "Alpha" });
  const shortcut = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    title: "Sorted shortcut",
    url: `place:parent=${folder.guid}&sort=${Ci.nsINavHistoryQueryOptions.SORT_BY_TITLE_ASCENDING}`,
  });
  try {
    const { component } = await showBookmarks(window);
    const toolbar = await openToolbarFolder(component.bookmarkList);
    const shortcutElement = await BookmarksTestUtils.findBookmarkItemByGuid(
      toolbar.querySelector("bookmark-list"),
      "folderEls",
      shortcut.guid
    );
    await openFolder(shortcutElement);
    const list = shortcutElement.querySelector("bookmark-list");
    await BookmarksTestUtils.findBookmarkItemByGuid(list, "rowEls", first.guid);
    Assert.deepEqual(
      list.tabItems.map(item => item.guid),
      [first.guid, last.guid],
      "A folder query uses Places' requested sort order"
    );
    const physical = await PlacesUtils.promiseBookmarksTree(folder.guid);
    Assert.deepEqual(
      physical.children.map(item => item.guid),
      [last.guid, first.guid],
      "Viewing a sorted query does not reorder the physical folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: shortcut.guid },
      { guid: folder.guid },
    ]);
  }
});

add_task(async function test_sorted_query_metadata_and_live_membership() {
  const folder = await addFolder("Query metadata fixture");
  const urls = ["c", "a", "b"].map(
    name => `https://example.com/query-metadata-fixture-${name}`
  );
  const bookmarks = [];
  const queries = [];
  const tag = "query-metadata-fixture";
  const created = new Date(2024, 0, 1);
  const modified = new Date(2024, 0, 10);
  try {
    for (const [index, title] of ["Cedar", "Aspen", "Birch"].entries()) {
      const item = await addBookmark({
        parentGuid: folder.guid,
        title,
        url: urls[index],
      });
      bookmarks.push(item);
      PlacesUtils.tagging.tagURI(Services.io.newURI(urls[index]), [tag]);
      await PlacesUtils.bookmarks.update({
        guid: item.guid,
        dateAdded: created,
        lastModified: modified,
      });
      await PlacesUtils.history.insert({
        url: urls[index],
        visits: Array.from({ length: 3 - index }, (_, visit) => ({
          date: new Date(2024, 0, 2 + visit, 12),
        })),
      });
    }
    for (const url of [
      `place:parent=${folder.guid}&sort=${Ci.nsINavHistoryQueryOptions.SORT_BY_VISITCOUNT_DESCENDING}&maxResults=2`,
      `place:parent=${folder.guid}`,
    ]) {
      queries.push(await addBookmark({ title: "Metadata query", url }));
    }
    const { component, contentWindow } = await showBookmarks(window);
    await chooseBookmarkViewOrder(component, contentWindow, "title");
    const children = query =>
      component.bookmarks.children
        .find(item => item.guid === PlacesUtils.bookmarks.toolbarGuid)
        .children.find(item => item.guid === query.guid).children;
    Assert.deepEqual(
      Array.from(children(queries[0]), item => item.guid),
      [bookmarks[1].guid, bookmarks[0].guid],
      "View sorting retains the limited query's backend membership"
    );
    for (const query of queries) {
      const item = children(query).find(
        child => child.guid === bookmarks[0].guid
      );
      Assert.equal(item.visitCount, 3, "Both query paths expose visit counts");
      Assert.equal(
        item.lastVisitTime,
        new Date(2024, 0, 4, 12).getTime() * 1000,
        "Both query paths expose the latest visit"
      );
      Assert.equal(item.tags, tag, "Both query paths expose tags");
      Assert.equal(
        item.dateAdded,
        created.getTime() * 1000,
        "Both query paths preserve creation time"
      );
      Assert.equal(
        item.lastModified,
        modified.getTime() * 1000,
        "Both query paths preserve modification time"
      );
    }
    await PlacesUtils.history.insert({
      url: urls[2],
      visits: Array.from({ length: 4 }, (_, i) => ({
        date: new Date(Date.now() - i),
      })),
    });
    await TestUtils.waitForCondition(() =>
      children(queries[0]).some(item => item.guid === bookmarks[2].guid)
    );
    Assert.deepEqual(
      Array.from(children(queries[0]), item => item.guid),
      [bookmarks[2].guid, bookmarks[0].guid],
      "A visit outside the previous result set refreshes limited query membership"
    );
    const physical = await PlacesUtils.promiseBookmarksTree(folder.guid);
    Assert.deepEqual(
      Array.from(physical.children, item => item.guid),
      bookmarks.map(item => item.guid),
      "Query refresh and view sorting preserve stored bookmark positions"
    );
  } finally {
    BookmarksTestUtils.close(window);
    for (const query of queries) {
      await PlacesUtils.bookmarks.remove(query.guid);
    }
    await PlacesUtils.bookmarks.remove(folder.guid);
    for (const url of urls) {
      PlacesUtils.tagging.untagURI(Services.io.newURI(url), [tag]);
    }
    await PlacesUtils.history.remove(urls);
  }
});
