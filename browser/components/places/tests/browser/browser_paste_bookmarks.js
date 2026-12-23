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

async function createPasteFolder(title) {
  return PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title,
  });
}

async function pasteAt(component, guid) {
  const target = await BookmarksTestUtils.revealItem(component, guid);
  const previousUndoEntry = PlacesTransactions.topUndoEntry;
  await activateManagementBookmarkMenuItem(
    component,
    target,
    "firefoxview-bookmarks-context-paste"
  );
  await TestUtils.waitForCondition(
    () => PlacesTransactions.topUndoEntry !== previousUndoEntry,
    "The paste finishes as an undoable operation"
  );
}

add_task(async function test_cut_paste_preserves_bookmark_identity_and_date() {
  const source = await createPasteFolder("Cut source");
  const destination = await createPasteFolder("Cut destination");
  const dateAdded = new Date("2025-01-02T10:10:00Z");
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: source.guid,
    url: "https://example.com/paste-date-fixture",
    title: "Date fixture",
    dateAdded,
  });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    const element = await BookmarksTestUtils.revealItem(
      component,
      bookmark.guid
    );
    await activateManagementBookmarkMenuItem(
      component,
      element,
      "firefoxview-bookmarks-context-cut"
    );
    await pasteAt(component, destination.guid);
    const contents = await PlacesUtils.promiseBookmarksTree(destination.guid);
    Assert.equal(contents.children.length, 1, "Cut paste moves one bookmark");
    Assert.equal(
      contents.children[0].guid,
      bookmark.guid,
      "Moving preserves bookmark identity"
    );
    Assert.equal(
      contents.children[0].dateAdded,
      PlacesUtils.toPRTime(dateAdded),
      "Moving preserves the original creation date"
    );
    Assert.equal(
      contents.children[0].uri,
      bookmark.url.href,
      "Moving preserves the URL"
    );
    Assert.equal(
      contents.children[0].title,
      bookmark.title,
      "Moving preserves the title"
    );
    const previous = await PlacesUtils.promiseBookmarksTree(source.guid);
    Assert.ok(
      !previous.children?.length,
      "The source folder no longer contains the moved bookmark"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUIUtils.clearBookmarkClipboard();
    await PlacesUtils.bookmarks.remove([source.guid, destination.guid]);
  }
});

async function checkMultiplePaste({ copy = false, sameFolder = false } = {}) {
  const source = await createPasteFolder("Multiple paste source");
  const destination = sameFolder
    ? source
    : await createPasteFolder("Multiple paste destination");
  const bookmarks = [];
  const targets = [];
  for (let index = 0; index < 10; index++) {
    bookmarks.push(
      await PlacesUtils.bookmarks.insert({
        parentGuid: source.guid,
        title: `Source ${index}`,
        url: `https://example.com/source/${index}`,
      })
    );
    if (!sameFolder) {
      targets.push(
        await PlacesUtils.bookmarks.insert({
          parentGuid: destination.guid,
          title: `Target ${index}`,
          url: `https://example.com/target/${index}`,
        })
      );
    }
  }
  const indexes = [0, 3, 6, 9];
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const first = await BookmarksTestUtils.revealItem(
      component,
      bookmarks[0].guid
    );
    const list = first.getRootNode().host;
    let focused = first;
    for (const index of indexes.slice(1)) {
      await list.renderItemForGuid(bookmarks[index].guid);
      focused = await BookmarksTestUtils.findBookmarkItemByGuid(
        list,
        "rowEls",
        bookmarks[index].guid
      );
      focused.scrollIntoView({ block: "nearest" });
      EventUtils.synthesizeMouseAtCenter(
        focused.mainEl,
        { accelKey: true },
        contentWindow
      );
      await TestUtils.waitForCondition(
        () => focused.selected,
        "The source bookmark joins the selection"
      );
    }
    focused.focus();
    EventUtils.synthesizeKey(
      copy ? "c" : "x",
      { accelKey: true },
      contentWindow
    );
    Assert.ok(
      Services.clipboard.hasDataMatchingFlavors(
        [PlacesUtils.TYPE_X_MOZ_PLACE],
        Ci.nsIClipboard.kGlobalClipboard
      ),
      "The selected bookmarks reach the clipboard"
    );
    await pasteAt(component, (sameFolder ? bookmarks : targets)[4].guid);
    const contents = await PlacesUtils.promiseBookmarksTree(destination.guid);
    if (sameFolder) {
      Assert.deepEqual(
        contents.children.map(item => item.guid),
        [1, 2, 4, 0, 3, 6, 9, 5, 7, 8].map(index => bookmarks[index].guid),
        "Cutting within a folder inserts the selection after the target without shifting unrelated items incorrectly"
      );
    } else if (copy) {
      Assert.deepEqual(
        contents.children.map(item => item.uri),
        [
          ...targets.slice(0, 5).map(item => item.url.href),
          ...indexes.map(index => bookmarks[index].url.href),
          ...targets.slice(5).map(item => item.url.href),
        ],
        "Copied bookmarks appear after the selected target in source order"
      );
      indexes.forEach((index, offset) => {
        const copied = contents.children[5 + offset];
        Assert.notEqual(
          copied.guid,
          bookmarks[index].guid,
          "A copied bookmark gets a new identity"
        );
        Assert.equal(
          copied.title,
          bookmarks[index].title,
          "Copy preserves the title"
        );
      });
      const original = await PlacesUtils.promiseBookmarksTree(source.guid);
      Assert.deepEqual(
        original.children.map(item => item.guid),
        bookmarks.map(item => item.guid),
        "Copy preserves every source bookmark"
      );
    } else {
      Assert.deepEqual(
        contents.children.map(item => item.guid),
        [
          ...targets.slice(0, 5).map(item => item.guid),
          ...indexes.map(index => bookmarks[index].guid),
          ...targets.slice(5).map(item => item.guid),
        ],
        "Cut bookmarks retain their order and appear after the selected target"
      );
      const original = await PlacesUtils.promiseBookmarksTree(source.guid);
      Assert.deepEqual(
        original.children.map(item => item.guid),
        bookmarks
          .filter((item, index) => !indexes.includes(index))
          .map(item => item.guid),
        "Unselected source bookmarks keep their order"
      );
    }
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUIUtils.clearBookmarkClipboard();
    await PlacesUtils.bookmarks.remove(
      sameFolder ? source.guid : [source.guid, destination.guid]
    );
  }
}

add_task(async function test_cut_multiple_bookmarks_to_another_folder() {
  await checkMultiplePaste();
});
add_task(async function test_cut_multiple_bookmarks_within_the_same_folder() {
  await checkMultiplePaste({ sameFolder: true });
});
add_task(async function test_copy_multiple_bookmarks_preserves_order() {
  await checkMultiplePaste({ copy: true });
});

function setForeignClipboard(payload) {
  const transferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  transferable.init(null);
  for (const [flavor, text] of [
    [PlacesUtils.TYPE_X_MOZ_PLACE, JSON.stringify(payload)],
    [
      PlacesUtils.TYPE_X_MOZ_PLACE_ACTION,
      `cut,${Services.dirsvc.get("ProfD", Ci.nsIFile).leafName}`,
    ],
  ]) {
    transferable.addDataFlavor(flavor);
    transferable.setTransferData(flavor, PlacesUtils.toISupportsString(text));
  }
  Services.clipboard.setData(
    transferable,
    null,
    Ci.nsIClipboard.kGlobalClipboard
  );
}

add_task(async function test_foreign_bookmark_and_separator_paste() {
  for (const separator of [false, true]) {
    const destination = await createPasteFolder("Foreign paste destination");
    const original = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.unfiledGuid,
      url: "https://example.com/local-guid-collision",
    });
    const foreignUrl = "https://example.com/foreign-paste";
    setForeignClipboard({
      type: separator
        ? PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR
        : PlacesUtils.TYPE_X_MOZ_PLACE,
      instanceId: "another-browser-instance",
      itemGuid: original.guid,
      uri: separator ? undefined : foreignUrl,
      title: "Foreign fixture",
    });
    try {
      const { component } = await BookmarksTestUtils.showBookmarks(window);
      await pasteAt(component, destination.guid);
      const contents = await PlacesUtils.promiseBookmarksTree(destination.guid);
      Assert.equal(
        contents.children.length,
        1,
        "Foreign paste creates one item"
      );
      Assert.notEqual(
        contents.children[0].guid,
        original.guid,
        "A foreign clipboard GUID is not used as a local identity"
      );
      Assert.equal(
        contents.children[0].type,
        separator
          ? PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR
          : PlacesUtils.TYPE_X_MOZ_PLACE,
        "Foreign paste preserves item kind"
      );
      if (!separator) {
        Assert.equal(
          contents.children[0].uri,
          foreignUrl,
          "Foreign paste uses its URL rather than a colliding local GUID"
        );
        Assert.equal(
          contents.children[0].title,
          "Foreign fixture",
          "Foreign paste preserves the supplied title"
        );
      }
      Assert.equal(
        (await PlacesUtils.bookmarks.fetch(original.guid)).parentGuid,
        original.parentGuid,
        "Foreign cut data never moves a local bookmark"
      );
      Assert.ok(
        Services.clipboard.hasDataMatchingFlavors(
          [PlacesUtils.TYPE_X_MOZ_PLACE],
          Ci.nsIClipboard.kGlobalClipboard
        ),
        "Foreign cut data is treated as a repeatable copy"
      );
    } finally {
      BookmarksTestUtils.close(window);
      PlacesUIUtils.clearBookmarkClipboard();
      await PlacesUtils.bookmarks.remove([destination.guid, original.guid]);
    }
  }
});

add_task(
  async function test_invalid_urls_are_reported_without_losing_valid_items() {
    const invalidUrl = "https://exa:mple.com/";
    const validUrls = [
      "https://example.com/valid-first",
      "https://example.com/valid-second",
    ];
    for (const includeValid of [true, false]) {
      const destination = await createPasteFolder("Invalid URL destination");
      const prompt = Services.prompt;
      const diagnostic = Promise.withResolvers();
      Services.prompt = {
        QueryInterface: ChromeUtils.generateQI(["nsIPromptService"]),
        alert: (_window, _title, message) => diagnostic.resolve(message),
      };
      try {
        Cc["@mozilla.org/widget/clipboardhelper;1"]
          .getService(Ci.nsIClipboardHelper)
          .copyString(
            (includeValid
              ? [validUrls[0], invalidUrl, validUrls[1]]
              : [invalidUrl]
            ).join("\n")
          );
        const { component } = await BookmarksTestUtils.showBookmarks(window);
        const target = await BookmarksTestUtils.revealItem(
          component,
          destination.guid
        );
        await activateManagementBookmarkMenuItem(
          component,
          target,
          "firefoxview-bookmarks-context-paste"
        );
        const message = await diagnostic.promise;
        Assert.ok(
          message.includes(invalidUrl),
          "The diagnostic identifies the rejected URL"
        );
        const contents = await PlacesUtils.promiseBookmarksTree(
          destination.guid
        );
        Assert.deepEqual(
          (contents.children ?? []).map(item => item.uri),
          includeValid ? validUrls : [],
          "Pasting keeps valid URLs in order and skips invalid input"
        );
      } finally {
        Services.prompt = prompt;
        BookmarksTestUtils.close(window);
        PlacesUIUtils.clearBookmarkClipboard();
        await PlacesUtils.bookmarks.remove(destination.guid);
      }
    }
  }
);
