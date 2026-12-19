/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

add_task(
  async function test_folder_picker_restores_obfuscated_expansion_state() {
    const folder = await PlacesUtils.bookmarks.insert({
      title: "Expansion fixture",
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    });
    const bookmark = await PlacesUtils.bookmarks.insert({
      parentGuid: PlacesUtils.bookmarks.toolbarGuid,
      url: "https://example.com/folder-picker",
    });
    await PlacesUtils.bookmarks.insert({
      title: "Nested fixture",
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      parentGuid: folder.guid,
    });
    let documentURI;
    let storedKey;
    const showPicker = async dialogWin => {
      dialogWin.document.getElementById("editBMPanel_foldersExpander").click();
      const tree = await TestUtils.waitForCondition(() => {
        const element = dialogWin.document.getElementById(
          "editBMPanel_folderTree"
        );
        return element?.view && element;
      }, "The retained folder picker creates its tree");
      tree.selectItems([folder.guid]);
      return tree;
    };
    try {
      await withBookmarkEditDialog(bookmark.guid, true, async dialogWin => {
        const tree = await showPicker(dialogWin);
        const row = tree.view.selection.currentIndex;
        const uri = tree.selectedNode.uri;
        documentURI = dialogWin.document.documentURI;
        storedKey = PlacesUIUtils.obfuscateUrlForXulStore(uri);
        Services.xulStore.removeValue(documentURI, storedKey, "open");
        Assert.ok(
          !tree.view.isContainerOpen(row),
          "The fixture starts collapsed"
        );
        tree.focus();
        EventUtils.synthesizeKey("KEY_ArrowRight", {}, dialogWin);
        await TestUtils.waitForCondition(() => tree.view.isContainerOpen(row));
        Assert.equal(
          Services.xulStore.getValue(documentURI, storedKey, "open"),
          "true",
          "Opening the folder persists its expansion using an obfuscated key"
        );
        Assert.equal(
          Services.xulStore.getValue(documentURI, uri, "open"),
          "",
          "The raw query URI is not used as the storage key"
        );
      });
      await withBookmarkEditDialog(bookmark.guid, true, async dialogWin => {
        const tree = await showPicker(dialogWin);
        Assert.ok(
          tree.view.isContainerOpen(tree.view.selection.currentIndex),
          "Reopening the dialog restores the expanded folder"
        );
      });
    } finally {
      if (storedKey) {
        Services.xulStore.removeValue(documentURI, storedKey, "open");
      }
      await PlacesUtils.bookmarks.remove(bookmark.guid);
      await PlacesUtils.bookmarks.remove(folder.guid);
    }
  }
);
