/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

add_setup(async () => {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    BookmarksTestUtils.close(window);
    PlacesUIUtils.clearBookmarkClipboard();
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

async function createCutFixture() {
  const folder = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Cut feedback fixtures",
  });
  const bookmarks = [];
  for (let index = 0; index < 3; index++) {
    bookmarks.push(
      await PlacesUtils.bookmarks.insert({
        parentGuid: folder.guid,
        url: `https://example.com/cut-feedback-${index}`,
      })
    );
  }
  return { folder, bookmarks };
}

async function cutBookmark(component, bookmark) {
  const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
  await activateManagementBookmarkMenuItem(
    component,
    row,
    "firefoxview-bookmarks-context-cut"
  );
  await TestUtils.waitForCondition(
    () => row.hasAttribute("cutting"),
    "Cutting an item marks the source"
  );
  Assert.less(
    Number(component.documentGlobal.getComputedStyle(row).opacity),
    1,
    "The cut state is visibly distinguished"
  );
}

async function waitForNoCutMarks(component) {
  await TestUtils.waitForCondition(
    () =>
      component
        .getNodesInOrder()
        .every(node => !node.domNode?.hasAttribute("cutting")),
    "No rendered bookmark retains a stale cut mark"
  );
}

add_task(async function test_paste_clears_cut_feedback() {
  const { folder, bookmarks } = await createCutFixture();
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    for (const [source, target] of [
      [bookmarks[0], bookmarks[1]],
      [bookmarks[1], bookmarks[2]],
    ]) {
      await cutBookmark(component, source);
      const targetElement = await BookmarksTestUtils.revealItem(
        component,
        target.guid
      );
      const previousUndoEntry = PlacesTransactions.topUndoEntry;
      await activateManagementBookmarkMenuItem(
        component,
        targetElement,
        "firefoxview-bookmarks-context-paste"
      );
      await TestUtils.waitForCondition(
        () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
        "The move finishes"
      );
      await waitForNoCutMarks(component);
    }
    const contents = await PlacesUtils.promiseBookmarksTree(folder.guid);
    Assert.deepEqual(
      contents.children.map(item => item.guid),
      [bookmarks[0].guid, bookmarks[2].guid, bookmarks[1].guid],
      "Repeated cut/paste operations preserve their intended order"
    );
    Assert.ok(
      !Services.clipboard.hasDataMatchingFlavors(
        [PlacesUtils.TYPE_X_MOZ_PLACE],
        Ci.nsIClipboard.kGlobalClipboard
      ),
      "A consumed cut cannot be pasted again"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});

add_task(async function test_replacing_clipboard_clears_cut_feedback() {
  const { folder, bookmarks } = await createCutFixture();
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    await cutBookmark(component, bookmarks[0]);
    Cc["@mozilla.org/widget/clipboardhelper;1"]
      .getService(Ci.nsIClipboardHelper)
      .copyString("https://example.com/external-clipboard");
    await waitForNoCutMarks(component);
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(bookmarks[0].guid)).parentGuid,
      folder.guid,
      "Replacing the clipboard does not move or remove the cut source"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});

add_task(async function test_pending_paste_preserves_new_clipboard_data() {
  const { folder, bookmarks } = await createCutFixture();
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const transferFinished = Promise.withResolvers();
  let transferStarted = false;
  const originalTransfer = PlacesUIUtils.handleTransferItems;
  const stub = sinon
    .stub(PlacesUIUtils, "handleTransferItems")
    .callsFake(async (...args) => {
      transferStarted = true;
      started.resolve();
      try {
        await release.promise;
        return await originalTransfer.apply(PlacesUIUtils, args);
      } finally {
        transferFinished.resolve();
      }
    });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    await cutBookmark(component, bookmarks[0]);
    const target = await BookmarksTestUtils.revealItem(
      component,
      bookmarks[1].guid
    );
    const previousUndoEntry = PlacesTransactions.topUndoEntry;
    await activateManagementBookmarkMenuItem(
      component,
      target,
      "firefoxview-bookmarks-context-paste"
    );
    await started.promise;
    const newText = "https://example.com/new-clipboard-during-paste";
    Cc["@mozilla.org/widget/clipboardhelper;1"]
      .getService(Ci.nsIClipboardHelper)
      .copyString(newText);
    release.resolve();
    await TestUtils.waitForCondition(
      () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
      "The pending paste finishes"
    );
    const transferable = Cc[
      "@mozilla.org/widget/transferable;1"
    ].createInstance(Ci.nsITransferable);
    transferable.init(null);
    transferable.addDataFlavor(PlacesUtils.TYPE_PLAINTEXT);
    Services.clipboard.getData(transferable, Ci.nsIClipboard.kGlobalClipboard);
    const data = {};
    transferable.getTransferData(PlacesUtils.TYPE_PLAINTEXT, data);
    Assert.equal(
      data.value.QueryInterface(Ci.nsISupportsString).data,
      newText,
      "Completing an earlier paste does not clear newer clipboard contents"
    );
    const contents = await PlacesUtils.promiseBookmarksTree(folder.guid);
    Assert.deepEqual(
      contents.children.map(item => item.guid),
      [bookmarks[1].guid, bookmarks[0].guid, bookmarks[2].guid],
      "The pending paste still uses its original clipboard snapshot"
    );
    await waitForNoCutMarks(component);
  } finally {
    release.resolve();
    if (transferStarted) {
      await transferFinished.promise;
    }
    stub.restore();
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});
