/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { showBookmarks, openToolbarFolder } = BookmarksTestUtils;

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  });
});

add_task(async function test_folder_expansion_and_navigation() {
  const bookmark = await addBookmark();
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const toolbar = await openToolbarFolder(component.bookmarkList);
    const summary = toolbar.querySelector("summary");
    summary.focus();

    const collapsed = BrowserTestUtils.waitForEvent(toolbar, "toggle");
    EventUtils.synthesizeKey("KEY_ArrowLeft", {}, contentWindow);
    await collapsed;
    Assert.ok(!toolbar.open, "Left leaves the folder collapsed");
    Assert.ok(isActiveElement(summary), "Collapsing keeps focus on the folder");

    const expanded = BrowserTestUtils.waitForEvent(toolbar, "toggle");
    EventUtils.synthesizeKey("KEY_ArrowRight", {}, contentWindow);
    await expanded;
    Assert.ok(toolbar.open, "Right leaves the folder expanded");
    Assert.ok(isActiveElement(summary), "Expanding keeps focus on the folder");

    const row = await getBookmarkRow(component.bookmarkList, bookmark);
    await focusWithKeyboard(row, "KEY_ArrowRight", contentWindow);
    Assert.ok(isActiveElement(row), "Right enters the expanded folder");
    await focusWithKeyboard(summary, "KEY_ArrowLeft", contentWindow);
    Assert.ok(isActiveElement(summary), "Left returns to the parent");
    Assert.ok(toolbar.open, "Returning from a child leaves its parent open");

    await focusWithKeyboard(row, "KEY_ArrowDown", contentWindow);
    Assert.ok(isActiveElement(row), "Down enters the expanded folder");
    await focusWithKeyboard(summary, "KEY_ArrowUp", contentWindow);
    Assert.ok(
      isActiveElement(summary),
      "Up from the first row reaches its parent"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});

add_task(async function test_navigation_across_sibling_folders() {
  const first = await addFolder();
  const second = await addFolder();
  try {
    const start = await addBookmark({ parentGuid: first.guid });
    const end = await addBookmark({
      parentGuid: first.guid,
      url: "https://example.org/last",
    });
    await addBookmark({ parentGuid: second.guid });

    const { component, contentWindow } = await showBookmarks(window);
    const list = component.bookmarkList;
    const firstRow = await getBookmarkRow(list, start);
    const lastRow = await getBookmarkRow(list, end);
    const nextFolder = await getBookmarkFolder(list, second);
    const summary = nextFolder.querySelector("summary");

    firstRow.focus();
    await focusWithKeyboard(lastRow, "KEY_ArrowDown", contentWindow);
    Assert.ok(isActiveElement(lastRow), "Down advances to the second row");
    await focusWithKeyboard(summary, "KEY_ArrowDown", contentWindow);
    Assert.ok(isActiveElement(summary), "Down crosses to the next folder");
    await focusWithKeyboard(lastRow, "KEY_ArrowUp", contentWindow);
    Assert.ok(
      isActiveElement(lastRow),
      "Up returns to the previous folder's last row"
    );
    await focusWithKeyboard(firstRow, "KEY_ArrowUp", contentWindow);
    Assert.ok(isActiveElement(firstRow), "Up returns to the first row");
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(first.guid);
    await PlacesUtils.bookmarks.remove(second.guid);
  }
});

add_task(async function test_only_active_row_is_tab_stop() {
  await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.toolbarGuid,
    children: [
      { url: "https://example.com/one/", title: "One" },
      { url: "https://example.com/two/", title: "Two" },
    ],
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  const toolbarDetails = await openToolbarFolder(tabList);
  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.rowEls.length === 2
  );
  await Promise.all([...nestedList.rowEls].map(row => row.updateComplete));

  info("Navigate into the folder and down to the second row.");
  const toolbarSummary = toolbarDetails.querySelector("summary");
  toolbarSummary.focus();
  await focusWithKeyboard(nestedList.rowEls[0], "KEY_ArrowDown", contentWindow);
  await focusWithKeyboard(nestedList.rowEls[1], "KEY_ArrowDown", contentWindow);

  Assert.equal(
    nestedList.rowEls[0].getAttribute("tabindex"),
    -1,
    "The unselected row is not a tab stop."
  );
  Assert.equal(
    nestedList.rowEls[1].getAttribute("tabindex"),
    0,
    "The selected row is a tab stop."
  );

  info("Tab from the focused row exits the panel.");
  const panelBlurred = BrowserTestUtils.waitForEvent(contentWindow, "blur");
  EventUtils.synthesizeKey("KEY_Tab", {}, contentWindow);
  await panelBlurred;
  Assert.ok(
    !contentWindow.document.hasFocus(),
    "Tab from a bookmark row moves focus out of the panel."
  );

  info("Shift+Tab returns to the active row, not another item.");
  const rowRefocused = BrowserTestUtils.waitForEvent(
    nestedList.rowEls[1],
    "focus"
  );
  EventUtils.synthesizeKey("KEY_Tab", { shiftKey: true });
  await rowRefocused;
  Assert.ok(
    isActiveElement(nestedList.rowEls[1]),
    "Shift+Tab returns focus to the active row."
  );

  BookmarksTestUtils.close(window);
  await PlacesUtils.bookmarks.eraseEverything();
});

add_task(async function test_keyboard_bookmark_clipboard_and_delete() {
  const { PlacesTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/PlacesTestUtils.sys.mjs"
  );
  const source = await addFolder("Keyboard source");
  const destination = await addFolder("Keyboard destination");
  const child = await addBookmark({
    parentGuid: source.guid,
    url: "https://example.com/keyboard-clipboard",
  });
  await addBookmark({ parentGuid: destination.guid });
  try {
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    const { component, contentWindow } = await showBookmarks(window);
    const sourceFolder = await getBookmarkFolder(
      component.bookmarkList,
      source
    );
    sourceFolder.querySelector("summary").focus();
    EventUtils.synthesizeKey("c", { accelKey: true }, contentWindow);
    Assert.ok(
      Services.clipboard.hasDataMatchingFlavors(
        [PlacesUtils.TYPE_X_MOZ_PLACE],
        Ci.nsIClipboard.kGlobalClipboard
      ),
      "Keyboard copy puts the selected folder on the clipboard"
    );
    const target = await getBookmarkFolder(component.bookmarkList, destination);
    target.querySelector("summary").focus();
    const copied = PlacesTestUtils.waitForNotification(
      "bookmark-added",
      events =>
        events.some(
          event =>
            event.url === child.url.href && event.parentGuid !== source.guid
        )
    );
    EventUtils.synthesizeKey("v", { accelKey: true }, contentWindow);
    const events = await copied;
    const copyGuid = events.find(
      event => event.url === child.url.href && event.parentGuid !== source.guid
    ).parentGuid;
    const copy = await PlacesUtils.promiseBookmarksTree(copyGuid);
    Assert.equal(
      copy.children.length,
      1,
      "Pasting a folder copies its contents"
    );
    Assert.equal(
      copy.children[0].uri,
      child.url.href,
      "The child URL is preserved"
    );
    Assert.equal(
      copy.parentGuid,
      destination.guid,
      "The folder is copied inside the paste target"
    );
    Assert.notEqual(copyGuid, source.guid, "Copy creates a distinct folder");
    Assert.ok(
      await PlacesUtils.bookmarks.fetch(source.guid),
      "Copy preserves its source"
    );

    const row = await getBookmarkRow(component.bookmarkList, child);
    row.focus();
    EventUtils.synthesizeKey("x", { accelKey: true }, contentWindow);
    const moveTarget = await getBookmarkFolder(
      component.bookmarkList,
      destination
    );
    moveTarget.querySelector("summary").focus();
    const moved = PlacesTestUtils.waitForNotification(
      "bookmark-moved",
      notifications => notifications.some(event => event.guid === child.guid)
    );
    EventUtils.synthesizeKey("v", { accelKey: true }, contentWindow);
    await moved;
    const movedBookmark = await PlacesUtils.bookmarks.fetch(child.guid);
    Assert.equal(
      movedBookmark.parentGuid,
      destination.guid,
      "Cut and paste moves the original bookmark"
    );
    const movedRow = await getBookmarkRow(
      component.bookmarkList,
      movedBookmark
    );
    movedRow.focus();
    const removed = PlacesTestUtils.waitForNotification(
      "bookmark-removed",
      notifications => notifications.some(event => event.guid === child.guid)
    );
    EventUtils.synthesizeKey("KEY_Delete", {}, contentWindow);
    await removed;
    Assert.equal(
      await PlacesUtils.bookmarks.fetch(child.guid),
      null,
      "Delete removes the focused bookmark"
    );
  } finally {
    Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([
      { guid: source.guid },
      { guid: destination.guid },
    ]);
  }
});

add_task(async function test_folder_selection_preserves_expansion_state() {
  const folder = await addFolder("Keyboard folder selection");
  await addBookmark({ parentGuid: folder.guid });
  try {
    const { component, contentWindow } = await showBookmarks(window);
    const details = await getBookmarkFolder(component.bookmarkList, folder);
    const summary = details.querySelector("summary");
    Assert.ok(!details.open, "The fixture starts collapsed");
    summary.focus();
    EventUtils.synthesizeKey(" ", { accelKey: true }, contentWindow);
    await TestUtils.waitForCondition(
      () => summary.getAttribute("aria-selected") === "true",
      "Keyboard selection is exposed to accessibility APIs"
    );
    Assert.ok(!details.open, "Selecting a folder does not expand it");
    EventUtils.synthesizeKey(" ", { accelKey: true }, contentWindow);
    await TestUtils.waitForCondition(
      () => summary.getAttribute("aria-selected") === "false",
      "The shortcut toggles the folder selection off"
    );
    EventUtils.synthesizeMouseAtCenter(
      summary,
      { accelKey: true },
      contentWindow
    );
    await TestUtils.waitForCondition(
      () => summary.getAttribute("aria-selected") === "true",
      "Pointer selection uses the same folder selection state"
    );
    Assert.ok(
      !details.open,
      "Pointer selection also leaves expansion unchanged"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});
