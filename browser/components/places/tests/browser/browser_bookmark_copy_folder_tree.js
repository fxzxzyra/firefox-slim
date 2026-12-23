/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    BookmarksTestUtils.close(window);
    PlacesUIUtils.clearBookmarkClipboard();
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

async function createFolderFixture() {
  const root = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Copy destination",
  });
  const source = await PlacesUtils.bookmarks.insert({
    parentGuid: root.guid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: '<b title="fixture">Folder & Co</b>',
  });
  const nested = await PlacesUtils.bookmarks.insert({
    parentGuid: source.guid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Nested fixture",
  });
  const urls = [
    "https://example.com/1",
    "https://example.com/2",
    "https://example.com/3",
  ];
  for (const url of urls) {
    await PlacesUtils.bookmarks.insert({ parentGuid: nested.guid, url });
  }
  return { root, source, urls };
}

function assertCopiedTree(source, copy) {
  Assert.notEqual(
    copy.guid,
    source.guid,
    "A copied item gets a distinct bookmark identity"
  );
  Assert.equal(copy.type, source.type, "Copy preserves item type");
  Assert.equal(
    copy.title,
    source.title,
    "Copy preserves the user-provided title"
  );
  Assert.equal(copy.uri, source.uri, "Copy preserves the bookmark URL");
  if (source.children) {
    Assert.equal(
      copy.children.length,
      source.children.length,
      "Copy preserves folder contents"
    );
    source.children.forEach((child, index) =>
      assertCopiedTree(child, copy.children[index])
    );
  }
}

function readClipboardString(flavor) {
  const transferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  transferable.init(null);
  transferable.addDataFlavor(flavor);
  Services.clipboard.getData(transferable, Ci.nsIClipboard.kGlobalClipboard);
  const data = {};
  transferable.getTransferData(flavor, data);
  return data.value.QueryInterface(Ci.nsISupportsString).data;
}

add_task(async function test_management_folder_copy_undo_redo() {
  const { root, source } = await createFolderFixture();
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    const sourceElement = await BookmarksTestUtils.revealItem(
      component,
      source.guid
    );
    await activateManagementBookmarkMenuItem(
      component,
      sourceElement,
      "firefoxview-bookmarks-context-copy"
    );
    const target = await BookmarksTestUtils.revealItem(component, root.guid);
    const previousUndoEntry = PlacesTransactions.topUndoEntry;
    await activateManagementBookmarkMenuItem(
      component,
      target,
      "firefoxview-bookmarks-context-paste"
    );
    await TestUtils.waitForCondition(
      () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
      "The folder copy finishes as an undoable action"
    );
    let contents = await PlacesUtils.promiseBookmarksTree(root.guid);
    Assert.equal(
      contents.children.length,
      2,
      "Pasting adds one complete folder tree"
    );
    Assert.equal(
      contents.children[0].guid,
      source.guid,
      "The source tree remains in place"
    );
    assertCopiedTree(contents.children[0], contents.children[1]);
    const copyGuid = contents.children[1].guid;
    await PlacesTransactions.undo();
    contents = await PlacesUtils.promiseBookmarksTree(root.guid);
    Assert.equal(contents.children.length, 1, "Undo removes the copied tree");
    Assert.equal(
      contents.children[0].guid,
      source.guid,
      "Undo preserves the source"
    );
    await PlacesTransactions.redo();
    contents = await PlacesUtils.promiseBookmarksTree(root.guid);
    Assert.equal(contents.children.length, 2, "Redo restores the copied tree");
    Assert.equal(
      contents.children[1].guid,
      copyGuid,
      "Redo restores the copy's identity"
    );
    assertCopiedTree(contents.children[0], contents.children[1]);
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(root.guid);
  }
});

add_task(
  async function test_folder_clipboard_interoperability_and_query_loop() {
    const { root, source, urls } = await createFolderFixture();
    const loopUri = `place:parent=${root.guid}`;
    await PlacesUtils.bookmarks.insert({
      parentGuid: source.guid,
      title: "Loop shortcut fixture",
      url: loopUri,
    });
    try {
      const { component } = await BookmarksTestUtils.showBookmarks(window);
      const element = await BookmarksTestUtils.revealItem(
        component,
        source.guid
      );
      await activateManagementBookmarkMenuItem(
        component,
        element,
        "firefoxview-bookmarks-context-copy"
      );
      const html = readClipboardString(PlacesUtils.TYPE_HTML);
      const parsed = new DOMParser().parseFromString(html, "text/html");
      Assert.deepEqual(
        [...parsed.querySelectorAll("a")].map(link =>
          link.getAttribute("href")
        ),
        [...urls, loopUri],
        "HTML copy exports links once without following a looping query"
      );
      Assert.ok(
        parsed.body.textContent.includes(source.title),
        "HTML copy preserves title text"
      );
      Assert.equal(
        parsed.querySelectorAll("b").length,
        0,
        "User-provided markup is escaped"
      );
      const text = readClipboardString(PlacesUtils.TYPE_PLAINTEXT);
      Assert.ok(
        text.includes(source.title),
        "Text copy preserves the folder title"
      );
      for (const url of [...urls, loopUri]) {
        Assert.equal(
          text.split(url).length - 1,
          1,
          "Text copy exports each link once"
        );
      }
    } finally {
      BookmarksTestUtils.close(window);
      await PlacesUtils.bookmarks.remove(root.guid);
    }
  }
);
