/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

const { showBookmarks } = BookmarksTestUtils;

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  });
});

add_task(async function test_bookmarks_drag_reorders_items() {
  const bmA = await addBookmark({
    title: "Drag First",
    url: "https://example.com/a",
  });
  const bmB = await addBookmark({
    title: "Drag Second",
    url: "https://example.com/b",
  });

  const bmC = await addBookmark({
    title: "Unmoved neighbor",
    url: "https://example.com/c",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const rowA = await getBookmarkRow(tabList, bmA);
  const rowB = await getBookmarkRow(tabList, bmB);
  ok(rowA && rowB, "Both bookmark rows are visible.");

  let fetchA = await PlacesUtils.bookmarks.fetch(bmA.guid);
  let fetchB = await PlacesUtils.bookmarks.fetch(bmB.guid);
  Assert.less(fetchA.index, fetchB.index, "Bookmark A is before B initially.");

  const rectB = rowB.getBoundingClientRect();
  EventUtils.synthesizeDrop(
    rowA,
    rowB,
    null,
    "move",
    contentWindow,
    contentWindow,
    {
      clientX: rectB.left + rectB.width / 2,
      clientY: rectB.top + rectB.height * 0.75,
      _domDispatchOnly: true,
    }
  );

  await TestUtils.waitForCondition(async () => {
    fetchA = await PlacesUtils.bookmarks.fetch(bmA.guid);
    fetchB = await PlacesUtils.bookmarks.fetch(bmB.guid);
    return fetchA.index > fetchB.index;
  }, "Bookmark A moves after B.");

  Assert.equal(
    fetchA.index,
    1,
    "Moving down inserts after the target bookmark"
  );
  Assert.equal(fetchB.index, 0, "The target shifts into the first position");
  Assert.equal(
    (await PlacesUtils.bookmarks.fetch(bmC.guid)).index,
    2,
    "The unrelated neighbor stays in place"
  );
  dropBookmark(
    await getBookmarkRow(tabList, bmA),
    await getBookmarkRow(tabList, bmB),
    contentWindow,
    "move",
    0.25
  );
  await TestUtils.waitForCondition(
    async () => (await PlacesUtils.bookmarks.fetch(bmA.guid)).index === 0,
    "Moving up restores the first bookmark"
  );
  Assert.equal(
    (await PlacesUtils.bookmarks.fetch(bmB.guid)).index,
    1,
    "Moving up restores its neighbor"
  );
  Assert.equal(
    (await PlacesUtils.bookmarks.fetch(bmC.guid)).index,
    2,
    "The third bookmark remains unmoved"
  );
  await PlacesUtils.bookmarks.remove([
    { guid: bmA.guid },
    { guid: bmB.guid },
    { guid: bmC.guid },
  ]);
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_drag_into_folder() {
  const folder = await addFolder("Drop Target Folder");
  await addBookmark({
    title: "Inside Folder Already",
    parentGuid: folder.guid,
  });
  const bm = await addBookmark({
    title: "Drag To Folder",
    url: "https://example.com/drag",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const bookmarkRow = await getBookmarkRow(tabList, bm);
  const folderSummary = (
    await getBookmarkFolder(tabList, folder)
  ).querySelector("summary");
  ok(
    bookmarkRow && folderSummary,
    "Bookmark row and folder summary are found."
  );

  const rectSummary = folderSummary.getBoundingClientRect();
  EventUtils.synthesizeDrop(
    bookmarkRow,
    folderSummary,
    null,
    "move",
    contentWindow,
    contentWindow,
    {
      clientX: rectSummary.left + rectSummary.width / 2,
      clientY: rectSummary.top + rectSummary.height * 0.5,
      _domDispatchOnly: true,
    }
  );

  await TestUtils.waitForCondition(async () => {
    const fetchBm = await PlacesUtils.bookmarks.fetch(bm.guid);
    return fetchBm.parentGuid === folder.guid;
  }, "Bookmark is moved into the folder.");

  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_drag_hover_expands_folder() {
  const folder = await addFolder("Hover Expand Folder");
  await addBookmark({
    title: "Inside Hover Folder",
    parentGuid: folder.guid,
  });
  const source = await addFolder("Drag Source Folder");
  const bm = await addBookmark({
    parentGuid: source.guid,
    title: "Hover Drag Source",
    url: "https://example.com/hover-drag",
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const bookmarkRow = await getBookmarkRow(tabList, bm);
  const folderDetails = await getBookmarkFolder(tabList, folder);
  const folderSummary = folderDetails.querySelector("summary");
  ok(bookmarkRow && folderSummary, "Source row and target folder are found.");
  ok(!folderDetails.open, "Target folder starts collapsed.");

  EventUtils.startDragSession(contentWindow, "move");
  try {
    const rect = folderSummary.getBoundingClientRect();
    EventUtils.synthesizeDragOver(
      bookmarkRow,
      folderSummary,
      null,
      "move",
      contentWindow,
      contentWindow,
      {
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height * 0.5,
        _domDispatchOnly: true,
      }
    );

    await TestUtils.waitForCondition(
      () => folderDetails.open,
      "Collapsed folder auto-expands while hovered during a drag."
    );

    const bmAfter = await PlacesUtils.bookmarks.fetch(bm.guid);
    Assert.equal(
      bmAfter.parentGuid,
      source.guid,
      "Hovering must not move the dragged bookmark."
    );
  } finally {
    const sess = contentWindow.windowUtils.dragSession;
    if (sess) {
      sess.endDragSession(true);
    }
  }

  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  await PlacesUtils.bookmarks.remove({ guid: source.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_drag_url_to_folder() {
  const folder = await addFolder("URL Drop Target Folder");
  await addBookmark({
    title: "Existing Bookmark",
    parentGuid: folder.guid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const folderSummary = (
    await getBookmarkFolder(tabList, folder)
  ).querySelector("summary");
  ok(folderSummary, "Drop target folder summary found.");

  const rectSummary = folderSummary.getBoundingClientRect();
  const promiseAdded = PlacesTestUtils.waitForNotification("bookmark-added");
  // Use the browser tab as a neutral external drag source so the bookmark list's
  // own dragstart handler does not add TYPE_X_MOZ_PLACE data that would take
  // priority over the explicit text/x-moz-url data.
  EventUtils.synthesizeDrop(
    gBrowser.visibleTabs[0],
    folderSummary,
    [
      [
        {
          type: "text/x-moz-url",
          data: "https://example.com/dropped\nDropped URL",
        },
      ],
    ],
    "copy",
    window,
    contentWindow,
    {
      clientX: rectSummary.left + rectSummary.width / 2,
      clientY: rectSummary.top + rectSummary.height * 0.5,
      _domDispatchOnly: true,
    }
  );

  await promiseAdded;

  const fetchInfo = await PlacesUtils.bookmarks.fetch({
    url: "https://example.com/dropped",
  });
  ok(fetchInfo, "Dropped URL was bookmarked.");
  Assert.equal(
    fetchInfo.parentGuid,
    folder.guid,
    "Dropped URL bookmark is in the target folder."
  );

  await PlacesUtils.bookmarks.remove({ guid: folder.guid });
  BookmarksTestUtils.close(window);
});

add_task(async function test_bookmarks_drag_tab_after_bookmark() {
  const bm = await addBookmark({ title: "Tab Drop Target" });
  const next = await addBookmark({ url: "https://example.org/next" });
  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "https://example.com/tab-page"
  );

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const targetRow = await getBookmarkRow(tabList, bm);
  ok(targetRow, "Drop target bookmark row found.");

  const rectRow = targetRow.getBoundingClientRect();
  const promiseAdded = PlacesTestUtils.waitForNotification("bookmark-added");
  EventUtils.synthesizeDrop(
    tab,
    targetRow,
    null,
    "copy",
    window,
    contentWindow,
    {
      clientX: rectRow.left + rectRow.width / 2,
      clientY: rectRow.top + rectRow.height * 0.75,
      _domDispatchOnly: true,
    }
  );

  await promiseAdded;

  const fetchInfo = await PlacesUtils.bookmarks.fetch({
    url: "https://example.com/tab-page",
  });
  ok(fetchInfo, "Tab page was bookmarked after drag.");
  Assert.equal(
    fetchInfo.parentGuid,
    PlacesUtils.bookmarks.toolbarGuid,
    "Tab bookmark is in the toolbar folder."
  );
  Assert.equal(
    fetchInfo.index,
    bm.index + 1,
    "The tab is bookmarked after the target row."
  );

  await PlacesUtils.bookmarks.remove(fetchInfo.guid);
  await PlacesUtils.bookmarks.remove(next.guid);
  BrowserTestUtils.removeTab(tab);
  await PlacesUtils.bookmarks.remove(bm.guid);
  BookmarksTestUtils.close(window);
});

function dropBookmark(
  source,
  target,
  contentWindow,
  effect = "move",
  offset = 0.5
) {
  source.scrollIntoView({ block: "nearest" });
  target.scrollIntoView({ block: "nearest" });
  const rect = target.getBoundingClientRect();
  return EventUtils.synthesizeDrop(
    source,
    target,
    null,
    effect,
    contentWindow,
    contentWindow,
    {
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height * offset,
      _domDispatchOnly: true,
    }
  );
}

async function createDropFolder() {
  const folder = await addFolder(
    "Drop destination",
    PlacesUtils.bookmarks.unfiledGuid
  );
  await addBookmark({ parentGuid: folder.guid });
  return folder;
}

add_task(async function test_drag_root_creates_a_shortcut() {
  const root = await PlacesUtils.bookmarks.fetch(
    PlacesUtils.bookmarks.menuGuid
  );
  const bookmark = await addBookmark({ parentGuid: root.guid });
  const destination = await createDropFolder();
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const source = (
      await getBookmarkFolder(component.bookmarkList, root)
    ).querySelector("summary");
    const target = (
      await getBookmarkFolder(component.bookmarkList, destination)
    ).querySelector("summary");
    const added = PlacesTestUtils.waitForNotification(
      "bookmark-added",
      events => events.some(event => event.parentGuid === destination.guid)
    );
    dropBookmark(source, target, contentWindow);
    const events = await added;
    const shortcut = await PlacesUtils.bookmarks.fetch(
      events.find(event => event.parentGuid === destination.guid).guid
    );
    Assert.equal(
      shortcut.type,
      PlacesUtils.bookmarks.TYPE_BOOKMARK,
      "Dragging a root creates a query bookmark"
    );
    Assert.equal(
      shortcut.url.href,
      `place:parent=${root.guid}`,
      "The shortcut points to the original root"
    );
    Assert.notEqual(
      shortcut.guid,
      root.guid,
      "The shortcut has its own bookmark identity"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(root.guid)).parentGuid,
      PlacesUtils.bookmarks.rootGuid,
      "The protected root stays in place"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(bookmark.guid)).parentGuid,
      root.guid,
      "The root's contents stay in place"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: bookmark.guid },
      { guid: destination.guid },
    ]);
  }
});

add_task(async function test_drag_moves_a_bookmark_out_of_saved_query() {
  const bookmark = await addBookmark({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "query-drag-result-fixture",
    url: "https://example.com/query-drag-result",
  });
  const savedQuery = await addBookmark({
    title: "Drag query fixture",
    url: "place:queryType=1&terms=query-drag-result-fixture",
  });
  const destination = await createDropFolder();
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const query = await getBookmarkFolder(component.bookmarkList, savedQuery);
    await BookmarksTestUtils.openFolder(query);
    const row = await BookmarksTestUtils.findBookmarkItemByGuid(
      query.querySelector("bookmark-list"),
      "rowEls",
      bookmark.guid
    );
    const target = (
      await getBookmarkFolder(component.bookmarkList, destination)
    ).querySelector("summary");
    dropBookmark(row, target, contentWindow);
    await TestUtils.waitForCondition(
      async () =>
        (await PlacesUtils.bookmarks.fetch(bookmark.guid)).parentGuid ===
        destination.guid,
      "A bookmark can be moved from a saved-query result"
    );
    const matches = [];
    await PlacesUtils.bookmarks.fetch({ url: bookmark.url }, item =>
      matches.push(item)
    );
    Assert.equal(
      matches.length,
      1,
      "Moving a query result does not create a duplicate bookmark"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: savedQuery.guid },
      { guid: destination.guid },
    ]);
    if (await PlacesUtils.bookmarks.fetch(bookmark.guid)) {
      await PlacesUtils.bookmarks.remove(bookmark.guid);
    }
  }
});

add_task(async function test_drag_ancestor_with_selected_descendant() {
  for (const nested of [false, true]) {
    const parent = await addFolder("Selection fixtures");
    const folder = await addFolder("Selected ancestor", parent.guid);
    const childFolder = nested
      ? await addFolder("Intermediate folder", folder.guid)
      : folder;
    const bookmark = await addBookmark({ parentGuid: childFolder.guid });
    const destination = await createDropFolder();
    try {
      const { component, contentWindow } = await showBookmarks(window);
      const source = (
        await getBookmarkFolder(component.bookmarkList, folder)
      ).querySelector("summary");
      EventUtils.synthesizeMouseAtCenter(
        source,
        { accelKey: true },
        contentWindow
      );
      await TestUtils.waitForCondition(
        () => source.getAttribute("aria-selected") === "true",
        "The ancestor folder is selected"
      );
      const row = await getBookmarkRow(component.bookmarkList, bookmark);
      EventUtils.synthesizeMouseAtCenter(
        row.mainEl,
        { accelKey: true },
        contentWindow
      );
      await TestUtils.waitForCondition(
        () => row.selected,
        "The descendant bookmark is also selected"
      );
      const target = (
        await getBookmarkFolder(component.bookmarkList, destination)
      ).querySelector("summary");
      dropBookmark(source, target, contentWindow);
      await TestUtils.waitForCondition(
        async () =>
          (await PlacesUtils.bookmarks.fetch(folder.guid)).parentGuid ===
          destination.guid,
        "The selected ancestor moves to the destination"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(bookmark.guid)).parentGuid,
        childFolder.guid,
        "The selected descendant remains inside the moved subtree"
      );
      if (nested) {
        Assert.equal(
          (await PlacesUtils.bookmarks.fetch(childFolder.guid)).parentGuid,
          folder.guid,
          "The intermediate folder remains inside its parent"
        );
      }
      const contents = await PlacesUtils.promiseBookmarksTree(destination.guid);
      Assert.equal(
        contents.children.length,
        2,
        "Only the ancestor is added alongside the destination's existing bookmark"
      );
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove([
        { guid: parent.guid },
        { guid: destination.guid },
      ]);
    }
  }
});

add_task(async function test_drag_selected_siblings_preserves_subtrees() {
  const parent = await addFolder("Sibling fixtures");
  const folder = await addFolder("Selected folder", parent.guid);
  const child = await addBookmark({ parentGuid: folder.guid });
  const sibling = await addBookmark({ parentGuid: parent.guid });
  const unselected = await addBookmark({ parentGuid: parent.guid });
  const destination = await createDropFolder();
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const source = (
      await getBookmarkFolder(component.bookmarkList, folder)
    ).querySelector("summary");
    EventUtils.synthesizeMouseAtCenter(
      source,
      { accelKey: true },
      contentWindow
    );
    await TestUtils.waitForCondition(
      () => source.getAttribute("aria-selected") === "true",
      "The folder is selected"
    );
    const row = await getBookmarkRow(component.bookmarkList, sibling);
    EventUtils.synthesizeMouseAtCenter(
      row.mainEl,
      { accelKey: true },
      contentWindow
    );
    await TestUtils.waitForCondition(
      () => row.selected,
      "Its sibling bookmark is selected"
    );
    const target = (
      await getBookmarkFolder(component.bookmarkList, destination)
    ).querySelector("summary");
    dropBookmark(source, target, contentWindow);
    await TestUtils.waitForCondition(
      async () =>
        (await PlacesUtils.bookmarks.fetch(sibling.guid)).parentGuid ===
        destination.guid,
      "Both selected siblings move"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(folder.guid)).parentGuid,
      destination.guid,
      "The selected folder also moves"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(child.guid)).parentGuid,
      folder.guid,
      "Its child stays in the folder"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(unselected.guid)).parentGuid,
      parent.guid,
      "The unselected sibling stays in place"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: parent.guid },
      { guid: destination.guid },
    ]);
  }
});

add_task(async function test_drop_into_folder_shortcut_targets_real_folder() {
  const destination = await createDropFolder();
  const shortcut = await addBookmark({
    title: "Drop shortcut fixture",
    url: `place:parent=${destination.guid}`,
  });
  const source = await addBookmark({
    url: "https://example.com/shortcut-drop",
  });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const row = await getBookmarkRow(component.bookmarkList, source);
    const target = (
      await getBookmarkFolder(component.bookmarkList, shortcut)
    ).querySelector("summary");
    Assert.equal(
      dropBookmark(row, target, contentWindow),
      "move",
      "A real folder shortcut accepts the move"
    );
    await TestUtils.waitForCondition(
      async () =>
        (await PlacesUtils.bookmarks.fetch(source.guid)).parentGuid ===
        destination.guid,
      "The drop moves the bookmark into the shortcut's target folder"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(shortcut.guid)).parentGuid,
      shortcut.parentGuid,
      "The shortcut bookmark stays in place"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: shortcut.guid },
      { guid: destination.guid },
    ]);
    if (await PlacesUtils.bookmarks.fetch(source.guid)) {
      await PlacesUtils.bookmarks.remove(source.guid);
    }
  }
});

add_task(async function test_drop_into_tag_query_adds_membership() {
  const tag = "drop-query-tag-fixture";
  const tagged = await addBookmark({
    url: "https://example.com/tag-query-existing",
  });
  PlacesUtils.tagging.tagURI(tagged.url.URI, [tag]);
  const source = await addBookmark({
    url: "https://example.com/tag-query-dropped",
  });
  const savedQuery = await addBookmark({
    title: "Tag drop fixture",
    url: `place:tag=${tag}`,
  });
  const folderSource = await addFolder("Rejected tag container fixture");
  await addBookmark({ parentGuid: folderSource.guid });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const row = await getBookmarkRow(component.bookmarkList, source);
    const target = (
      await getBookmarkFolder(component.bookmarkList, savedQuery)
    ).querySelector("summary");
    const changed = PlacesTestUtils.waitForNotification(
      "bookmark-tags-changed",
      events => events.some(event => event.guid === source.guid)
    );
    Assert.equal(
      dropBookmark(row, target, contentWindow),
      "copy",
      "A tag target advertises a copy instead of moving the bookmark"
    );
    await changed;
    Assert.ok(
      PlacesUtils.tagging.getTagsForURI(source.url.URI).includes(tag),
      "The drop adds the query's tag"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(source.guid)).parentGuid,
      source.parentGuid,
      "Tagging a dropped bookmark preserves its folder"
    );
    const matches = [];
    await PlacesUtils.bookmarks.fetch({ url: source.url }, item =>
      matches.push(item)
    );
    Assert.equal(
      matches.length,
      1,
      "Dropping onto a tag query does not duplicate the bookmark"
    );
    const folderElement = (
      await getBookmarkFolder(component.bookmarkList, folderSource)
    ).querySelector("summary");
    const tagTarget = (
      await getBookmarkFolder(component.bookmarkList, savedQuery)
    ).querySelector("summary");
    Assert.equal(
      dropBookmark(folderElement, tagTarget, contentWindow),
      "none",
      "A folder cannot be tagged as though it were a URL"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(folderSource.guid)).parentGuid,
      folderSource.parentGuid,
      "A rejected tag drop preserves the folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUtils.tagging.untagURI(tagged.url.URI, [tag]);
    PlacesUtils.tagging.untagURI(source.url.URI, [tag]);
    await PlacesUtils.bookmarks.remove([
      { guid: tagged.guid },
      { guid: source.guid },
      { guid: savedQuery.guid },
      { guid: folderSource.guid },
    ]);
  }
});

add_task(
  async function test_drop_rejects_a_query_without_an_insertion_target() {
    const source = await addBookmark({
      title: "fixed-query-drop-fixture",
      url: "https://example.com/fixed-query-drop",
    });
    const savedQuery = await addBookmark({
      title: "Fixed query fixture",
      url: "place:queryType=1&sort=12&terms=fixed-query-drop-fixture",
    });
    try {
      const { component, contentWindow } = await showBookmarks(window);
      const row = await getBookmarkRow(component.bookmarkList, source);
      const target = (
        await getBookmarkFolder(component.bookmarkList, savedQuery)
      ).querySelector("summary");
      Assert.equal(
        dropBookmark(row, target, contentWindow),
        "none",
        "A sorted result query does not pretend to be an insertion folder"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(source.guid)).parentGuid,
        source.parentGuid,
        "A rejected drop leaves the bookmark in its original folder"
      );
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove([
        { guid: source.guid },
        { guid: savedQuery.guid },
      ]);
    }
  }
);

add_task(
  async function test_drag_all_items_to_their_current_folder_preserves_order() {
    const folder = await addFolder("Stable order fixture");
    const bookmarks = [];
    for (let index = 0; index < 3; index++) {
      bookmarks.push(
        await addBookmark({
          parentGuid: folder.guid,
          url: `https://example.com/stable-drag-order-${index}`,
        })
      );
    }
    try {
      const { component, contentWindow } = await showBookmarks(window);
      const firstRow = await getBookmarkRow(
        component.bookmarkList,
        bookmarks[0]
      );
      firstRow.focus();
      EventUtils.synthesizeKey("a", { accelKey: true }, contentWindow);
      await TestUtils.waitForCondition(
        () => firstRow.selected,
        "The list is selected before dragging"
      );
      const target = (
        await getBookmarkFolder(component.bookmarkList, folder)
      ).querySelector("summary");
      const previousUndoEntry = PlacesTransactions.topUndoEntry;
      dropBookmark(firstRow, target, contentWindow);
      await TestUtils.waitForCondition(
        () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
        "The undoable drop transaction finishes"
      );
      const contents = await PlacesUtils.promiseBookmarksTree(folder.guid);
      Assert.deepEqual(
        contents.children.map(item => item.guid),
        bookmarks.map(item => item.guid),
        "Dropping the complete selection onto its folder preserves its order"
      );
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove(folder.guid);
    }
  }
);

add_task(async function test_drop_into_a_virtual_tag_in_a_readonly_query() {
  const tag = "virtual-tag-drop-target";
  const tagged = await addBookmark({
    url: "https://example.com/virtual-tag-seed",
  });
  const source = await addBookmark({
    url: "https://example.com/virtual-tag-source",
  });
  PlacesUtils.tagging.tagURI(tagged.url.URI, [tag]);
  const tags = await addBookmark({
    title: "Tags root drop fixture",
    url: `place:type=${Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT}`,
  });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const sourceRow = await getBookmarkRow(component.bookmarkList, source);
    const tagsElement = await getBookmarkFolder(component.bookmarkList, tags);
    await BookmarksTestUtils.openFolder(tagsElement);
    const list = tagsElement.querySelector("bookmark-list");
    await TestUtils.waitForCondition(() =>
      list.tabItems.some(item => item.queryTag === tag)
    );
    const tagNode = list.tabItems.find(item => item.queryTag === tag);
    const tagElement = await BookmarksTestUtils.findBookmarkItemByGuid(
      list,
      "folderEls",
      tagNode.guid
    );
    const changed = PlacesTestUtils.waitForNotification(
      "bookmark-tags-changed",
      events => events.some(event => event.guid === source.guid)
    );
    Assert.equal(
      dropBookmark(
        sourceRow,
        tagElement.querySelector("summary"),
        contentWindow
      ),
      "copy",
      "A virtual tag remains a valid drop target inside a read-only query"
    );
    await changed;
    Assert.ok(
      PlacesUtils.tagging.getTagsForURI(source.url.URI).includes(tag),
      "The virtual target applies tag membership"
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(source.guid)).parentGuid,
      source.parentGuid,
      "Tagging preserves the source bookmark's physical folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUtils.tagging.untagURI(tagged.url.URI, [tag]);
    PlacesUtils.tagging.untagURI(source.url.URI, [tag]);
    await PlacesUtils.bookmarks.remove([
      { guid: tags.guid },
      { guid: tagged.guid },
      { guid: source.guid },
    ]);
  }
});

add_task(async function test_drop_into_a_nested_folder_through_a_saved_query() {
  const destination = await addFolder("Query parent drop fixture");
  const nested = await addFolder("Query nested drop fixture", destination.guid);
  await addBookmark({ parentGuid: nested.guid });
  const source = await addBookmark({
    url: "https://example.com/nested-query-drop",
  });
  const shortcut = await addBookmark({
    url: `place:parent=${destination.guid}`,
  });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const sourceRow = await getBookmarkRow(component.bookmarkList, source);
    const queryElement = await getBookmarkFolder(
      component.bookmarkList,
      shortcut
    );
    await BookmarksTestUtils.openFolder(queryElement);
    const nestedElement = await BookmarksTestUtils.findBookmarkItemByGuid(
      queryElement.querySelector("bookmark-list"),
      "folderEls",
      nested.guid
    );
    dropBookmark(
      sourceRow,
      nestedElement.querySelector("summary"),
      contentWindow
    );
    await TestUtils.waitForCondition(
      async () =>
        (await PlacesUtils.bookmarks.fetch(source.guid)).parentGuid ===
        nested.guid
    );
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(source.guid)).index,
      1,
      "Dropping through a query appends to the concrete nested folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: shortcut.guid },
      { guid: destination.guid },
    ]);
    if (await PlacesUtils.bookmarks.fetch(source.guid)) {
      await PlacesUtils.bookmarks.remove(source.guid);
    }
  }
});

add_task(
  async function test_sorted_view_blocks_reorder_but_allows_folder_drop() {
    const source = await addBookmark({
      title: "Sorted Zulu",
      url: "https://example.com/sorted-drop-source",
    });
    const target = await addBookmark({
      title: "Sorted Alpha",
      url: "https://example.com/sorted-drop-target",
    });
    const folder = await addFolder("Sorted destination");
    await addBookmark({
      parentGuid: folder.guid,
      title: "Existing destination child",
      url: "https://example.com/sorted-drop-existing",
    });
    const { component, contentWindow } = await showBookmarks(window);
    try {
      await chooseBookmarkViewOrder(component, contentWindow, "title");
      let sourceRow = await getBookmarkRow(component.bookmarkList, source);
      let targetRow = await getBookmarkRow(component.bookmarkList, target);
      let rect = targetRow.getBoundingClientRect();
      const result = EventUtils.synthesizeDrop(
        sourceRow,
        targetRow,
        null,
        "move",
        contentWindow,
        contentWindow,
        {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height * 0.25,
          _domDispatchOnly: true,
        }
      );
      Assert.equal(
        result,
        "none",
        "A sorted view does not expose a manual insertion position"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(source.guid)).index,
        source.index,
        "The source's stored position remains unchanged"
      );
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(target.guid)).index,
        target.index,
        "The target's stored position remains unchanged"
      );
      sourceRow = await getBookmarkRow(component.bookmarkList, source);
      const destination = (
        await getBookmarkFolder(component.bookmarkList, folder)
      ).querySelector("summary");
      rect = destination.getBoundingClientRect();
      const copied = PlacesTestUtils.waitForNotification(
        "bookmark-added",
        events => events.some(event => event.parentGuid === folder.guid)
      );
      EventUtils.synthesizeDrop(
        sourceRow,
        destination,
        null,
        "copy",
        contentWindow,
        contentWindow,
        {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          _domDispatchOnly: true,
        }
      );
      await copied;
      const children = (await PlacesUtils.promiseBookmarksTree(folder.guid))
        .children;
      Assert.equal(
        children.length,
        2,
        "Dropping into a real folder remains available while sorted"
      );
      Assert.equal(
        children[1].uri,
        source.url.href,
        "The dropped bookmark is appended to that folder"
      );
      await chooseBookmarkViewOrder(component, contentWindow, "none");
      sourceRow = await getBookmarkRow(component.bookmarkList, source);
      targetRow = await getBookmarkRow(component.bookmarkList, target);
      rect = targetRow.getBoundingClientRect();
      const moved = PlacesTestUtils.waitForNotification(
        "bookmark-moved",
        events => events.some(event => event.guid === source.guid)
      );
      EventUtils.synthesizeDrop(
        sourceRow,
        targetRow,
        null,
        "move",
        contentWindow,
        contentWindow,
        {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height * 0.75,
          _domDispatchOnly: true,
        }
      );
      await moved;
      Assert.greater(
        (await PlacesUtils.bookmarks.fetch(source.guid)).index,
        (await PlacesUtils.bookmarks.fetch(target.guid)).index,
        "Returning to manual order restores relative-position dragging"
      );
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove([
        { guid: source.guid },
        { guid: target.guid },
        { guid: folder.guid },
      ]);
    }
  }
);
