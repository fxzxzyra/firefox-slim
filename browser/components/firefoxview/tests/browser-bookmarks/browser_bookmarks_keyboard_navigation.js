/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { showBookmarks, openFolder } = BookmarksTestUtils;

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    BookmarksTestUtils.close(window);
  });
});

async function waitForNestedListRows(nestedList) {
  info("waiting for nested list rows to render");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => !!nestedList.rowEls.length || !!nestedList.folderEls.length
  );
  info("rowEls or folderEls found");
  if (nestedList.rowEls.length) {
    for (const rowEl of nestedList.rowEls) {
      await rowEl.updateComplete;
    }
  }
  info("rowEls updateComplete");
}

add_task(async function test_arrow_down_into_expanded_folder() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "Inside Bookmark",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await waitForNestedListRows(nestedList);

  const toolbarSummary = toolbarDetails.querySelector("summary");
  toolbarSummary.focus();

  info(
    "ArrowDown from expanded folder summary should focus first item inside."
  );
  const firstRow = nestedList.rowEls[0];
  await focusWithKeyboard(firstRow, "KEY_ArrowDown", contentWindow);
  ok(isActiveElement(firstRow), "First bookmark row inside folder is focused.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_up_from_first_row_focuses_parent_summary() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "Bookmark A",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await waitForNestedListRows(nestedList);

  const firstRow = nestedList.rowEls[0];
  firstRow.focus();

  const toolbarSummary = toolbarDetails.querySelector("summary");
  info("ArrowUp from first row should focus the parent folder summary.");
  await focusWithKeyboard(toolbarSummary, "KEY_ArrowUp", contentWindow);
  ok(isActiveElement(toolbarSummary), "Parent folder summary is focused.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_down_navigates_between_rows() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/1",
    title: "First",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/2",
    title: "Second",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.rowEls.length >= 2
  );

  const rows = nestedList.rowEls;
  rows[0].focus();

  info("ArrowDown should move from first to second row.");
  await focusWithKeyboard(rows[1], "KEY_ArrowDown", contentWindow);
  ok(isActiveElement(rows[1]), "Second row is focused.");

  info("ArrowUp should move back to first row.");
  await focusWithKeyboard(rows[0], "KEY_ArrowUp", contentWindow);
  ok(isActiveElement(rows[0]), "First row is focused again.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_down_from_last_row_to_next_folder() {
  const folder1 = await PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Folder One",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "In Folder One",
    parentGuid: folder1.guid,
  });
  const folder2 = await PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Folder Two",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  await PlacesUtils.bookmarks.insert({
    url: "https://example.org/",
    title: "In Folder Two",
    parentGuid: folder2.guid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  nestedList.scrollIntoView();
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.folderEls.length >= 2
  );

  const folder1Details = [...nestedList.folderEls].find(
    d =>
      d.querySelector("summary .bookmark-folder-title")?.textContent.trim() ===
      "Folder One"
  );
  const folder2Details = [...nestedList.folderEls].find(
    d =>
      d.querySelector("summary .bookmark-folder-title")?.textContent.trim() ===
      "Folder Two"
  );

  ok(folder1Details, "Folder One details element found.");
  ok(folder2Details, "Folder Two details element found.");

  await openFolder(folder1Details);
  const folder1NestedList = folder1Details.querySelector("bookmark-list");
  folder1Details.scrollIntoView();
  await waitForNestedListRows(folder1NestedList);

  const lastRow = folder1NestedList.rowEls[folder1NestedList.rowEls.length - 1];
  lastRow.focus();

  info("ArrowDown from last row should navigate to next folder summary.");
  await SimpleTest.promiseFocus(contentWindow);
  EventUtils.synthesizeKey("KEY_ArrowDown", {}, contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => {
      const folderTwo = [...nestedList.folderEls].find(
        d =>
          d
            .querySelector("summary .bookmark-folder-title")
            ?.textContent.trim() === "Folder Two"
      );
      return folderTwo && isActiveElement(folderTwo.querySelector("summary"));
    }
  );
  ok(
    isActiveElement(
      [...nestedList.folderEls]
        .find(
          d =>
            d
              .querySelector("summary .bookmark-folder-title")
              ?.textContent.trim() === "Folder Two"
        )
        ?.querySelector("summary")
    ),
    "Folder Two summary is focused."
  );

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_left_collapses_folder() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "A Bookmark",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const toolbarSummary = toolbarDetails.querySelector("summary");
  toolbarSummary.focus();

  info("ArrowLeft on an open folder summary should collapse it.");
  EventUtils.synthesizeKey("KEY_ArrowLeft", {}, contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    toolbarDetails,
    { attributes: true },
    () => !toolbarDetails.open
  );
  ok(!toolbarDetails.open, "Folder is collapsed.");
  ok(isActiveElement(toolbarSummary), "Summary retains focus after collapse.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_left_from_row_focuses_parent_summary() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "A Bookmark",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await waitForNestedListRows(nestedList);

  const firstRow = nestedList.rowEls[0];
  firstRow.focus();

  const toolbarSummary = toolbarDetails.querySelector("summary");
  info("ArrowLeft from a row should focus the parent folder summary.");
  await focusWithKeyboard(toolbarSummary, "KEY_ArrowLeft", contentWindow);
  ok(isActiveElement(toolbarSummary), "Parent folder summary is focused.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_right_expands_folder() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "A Bookmark",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  if (toolbarDetails.open) {
    toolbarDetails.querySelector("summary").click();
    await BrowserTestUtils.waitForMutationCondition(
      toolbarDetails,
      { attributes: true },
      () => !toolbarDetails.open
    );
  }

  const toolbarSummary = toolbarDetails.querySelector("summary");
  toolbarSummary.focus();

  info("ArrowRight on a closed folder summary should expand it.");
  EventUtils.synthesizeKey("KEY_ArrowRight", {}, contentWindow);
  await BrowserTestUtils.waitForMutationCondition(
    toolbarDetails,
    { attributes: true },
    () => toolbarDetails.open
  );
  ok(toolbarDetails.open, "Folder is expanded.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_right_enters_already_expanded_folder() {
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/",
    title: "A Bookmark",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await waitForNestedListRows(nestedList);

  const toolbarSummary = toolbarDetails.querySelector("summary");
  toolbarSummary.focus();

  const firstRow = nestedList.rowEls[0];
  info(
    "ArrowRight on an already-open folder should focus the first item inside."
  );
  await focusWithKeyboard(firstRow, "KEY_ArrowRight", contentWindow);
  ok(isActiveElement(firstRow), "First item inside the folder is focused.");

  BookmarksTestUtils.close(window);
});

add_task(async function test_arrow_up_enters_previous_expanded_folder() {
  const folder1 = await PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "First Folder",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  await PlacesUtils.bookmarks.insert({
    url: "https://example.com/last",
    title: "Last In First",
    parentGuid: folder1.guid,
  });
  const folder2 = await PlacesUtils.bookmarks.insert({
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Second Folder",
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  await PlacesUtils.bookmarks.insert({
    url: "https://example.org/second",
    title: "In Second Folder",
    parentGuid: folder2.guid,
  });

  const { component, contentWindow } = await showBookmarks(window);
  const tabList = component.bookmarkList;

  await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );

  const toolbarDetails = tabList.folderEls[0];
  await openFolder(toolbarDetails);

  const nestedList = toolbarDetails.querySelector("bookmark-list");
  nestedList.scrollIntoView();
  await BrowserTestUtils.waitForMutationCondition(
    nestedList.shadowRoot,
    { childList: true, subtree: true },
    () => nestedList.folderEls.length >= 2
  );

  const folder1Details = [...nestedList.folderEls].find(
    d =>
      d.querySelector("summary .bookmark-folder-title")?.textContent.trim() ===
      "First Folder"
  );
  const folder2Details = [...nestedList.folderEls].find(
    d =>
      d.querySelector("summary .bookmark-folder-title")?.textContent.trim() ===
      "Second Folder"
  );

  await openFolder(folder1Details);
  const folder1NestedList = folder1Details.querySelector("bookmark-list");
  // Scroll into view so the IntersectionObserver fires and the virtual-list
  // renders its items before we wait for them.
  folder1Details.scrollIntoView();
  await waitForNestedListRows(folder1NestedList);

  const folder2Summary = folder2Details.querySelector("summary");
  folder2Summary.focus();

  info(
    "ArrowUp from folder header should focus last item of previous expanded folder."
  );
  await SimpleTest.promiseFocus(contentWindow);

  EventUtils.synthesizeKey("KEY_ArrowUp", {}, contentWindow);

  await BrowserTestUtils.waitForMutationCondition(
    folder1NestedList.shadowRoot,
    { childList: true, subtree: true },
    () => {
      const rows = folder1NestedList.rowEls;
      return !!rows.length && isActiveElement(rows[rows.length - 1]);
    }
  );
  info("Last row in expanded previous folder is focused.");
  ok(
    isActiveElement(
      folder1NestedList.rowEls[folder1NestedList.rowEls.length - 1]
    ),
    "Last row in expanded previous folder is focused."
  );

  BookmarksTestUtils.close(window);
  await PlacesUtils.bookmarks.eraseEverything();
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

  const toolbarDetails = await BrowserTestUtils.waitForMutationCondition(
    tabList.shadowRoot,
    { childList: true, subtree: true },
    () => tabList.folderEls[0]
  );
  await openFolder(toolbarDetails);
  const nestedList = toolbarDetails.querySelector("bookmark-list");
  await waitForNestedListRows(nestedList);
  Assert.equal(nestedList.rowEls.length, 2, "Two bookmark rows are shown.");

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
