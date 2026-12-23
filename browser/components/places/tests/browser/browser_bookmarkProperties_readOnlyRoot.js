"use strict";

add_task(async function test_roots_cannot_be_edited_from_management() {
  const roots = [
    PlacesUtils.bookmarks.toolbarGuid,
    PlacesUtils.bookmarks.menuGuid,
    PlacesUtils.bookmarks.unfiledGuid,
  ];
  const bookmarks = [];
  const menu = document.getElementById("firefoxview-bookmarks-context-menu");
  try {
    for (const parentGuid of roots) {
      bookmarks.push(
        await PlacesUtils.bookmarks.insert({
          parentGuid,
          url: `https://example.com/root-protection/${parentGuid}`,
        })
      );
    }
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    for (const guid of roots) {
      const folder = await BookmarksTestUtils.findBookmarkItemByGuid(
        component.bookmarkList,
        "folderEls",
        guid
      );
      const shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
      EventUtils.synthesizeMouseAtCenter(
        folder.querySelector("summary"),
        { type: "contextmenu", button: 2 },
        contentWindow
      );
      await shown;
      for (const action of ["edit-bookmark", "delete-bookmark", "cut"]) {
        Assert.ok(
          document.getElementById(`firefoxview-bookmarks-context-${action}`)
            .disabled,
          `${action} is disabled for the protected root ${guid}`
        );
      }
      const hidden = BrowserTestUtils.waitForPopupEvent(menu, "hidden");
      menu.hidePopup();
      await hidden;
    }
  } finally {
    menu.hidePopup();
    BookmarksTestUtils.close(window);
    for (const bookmark of bookmarks) {
      await PlacesUtils.bookmarks.remove(bookmark.guid);
    }
  }
});
