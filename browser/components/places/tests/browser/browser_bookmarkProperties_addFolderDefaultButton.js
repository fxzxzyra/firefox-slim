"use strict";

add_task(async function add_folder_default_button() {
  const parentGuid = PlacesUtils.bookmarks.unfiledGuid;
  const bookmark = await PlacesUtils.bookmarks.insert({
    index: 0,
    parentGuid,
    url: "https://example.com/",
  });
  let folderGuid;
  try {
    folderGuid = await withBookmarksDialog(
      false,
      () =>
        PlacesUIUtils.showBookmarkDialog(
          {
            action: "add",
            type: "folder",
            defaultInsertionPoint: new PlacesInsertionPoint({
              parentGuid,
              index: 0,
            }),
            hiddenRows: ["folderPicker"],
          },
          window
        ),
      async dialogWin => {
        fillBookmarkTextField("editBMPanel_namePicker", "n", dialogWin, false);
        EventUtils.synthesizeKey("VK_RETURN", {}, dialogWin);
      }
    );
    const folder = await PlacesUtils.bookmarks.fetch(folderGuid);
    Assert.equal(
      folder.title,
      "n",
      "Enter accepts the new folder's edited title"
    );
    Assert.equal(folder.parentGuid, parentGuid, "The requested parent is used");
    Assert.equal(folder.index, 0, "The requested insertion index is used");
    Assert.equal(
      (await PlacesUtils.bookmarks.fetch(bookmark.guid)).index,
      1,
      "The existing bookmark shifts to the following index"
    );
  } finally {
    if (folderGuid) {
      await PlacesUtils.bookmarks.remove(folderGuid);
    }
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});
