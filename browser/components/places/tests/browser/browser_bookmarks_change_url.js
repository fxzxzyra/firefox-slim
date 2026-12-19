/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const TEST_URLS = ["https://example.com/", "https://example.org/"];

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

async function updateURL(guid, url) {
  await withBookmarkEditDialog(guid, false, async dialog => {
    fillBookmarkTextField("editBMPanel_locationField", url, dialog);
    dialog.document.getElementById("bookmarkpropertiesdialog").acceptDialog();
  });
  const bookmark = await PlacesUtils.bookmarks.fetch(guid);
  Assert.equal(bookmark.url.href, url, "The dialog saves the edited URL");
}

async function addBookmarks() {
  return Promise.all(
    TEST_URLS.map(url =>
      PlacesUtils.bookmarks.insert({
        parentGuid: PlacesUtils.bookmarks.toolbarGuid,
        url,
      })
    )
  );
}

add_task(async function test_url_edit_updates_management_tree() {
  const [first, second] = await addBookmarks();
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    await component.showInFolder(first.guid);
    const newURL = `${TEST_URLS[0]}?test`;
    await updateURL(first.guid, newURL);
    await TestUtils.waitForCondition(
      () =>
        component
          .getNodesInOrder()
          .some(
            node =>
              node.item.guid === first.guid && node.domNode?.url === newURL
          ),
      "The visible bookmark row reflects the saved URL"
    );
    Assert.ok(
      component
        .getNodesInOrder()
        .some(
          node =>
            node.item.guid === second.guid && node.item.url === TEST_URLS[1]
        ),
      "The other bookmark remains unchanged"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([first.guid, second.guid]);
  }
});

add_task(async function test_url_edit_updates_filtered_management_results() {
  const [first, second] = await addBookmarks();
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    component.searchInput.focus();
    EventUtils.sendString("example.org", contentWindow);
    await TestUtils.waitForCondition(
      () =>
        component.searchResults.length === 1 &&
        component.searchResults[0].guid === second.guid,
      "URL search finds the matching bookmark"
    );
    const newURL = `${TEST_URLS[1]}?test`;
    await updateURL(second.guid, newURL);
    await TestUtils.waitForCondition(
      () => component.bookmarkList.rowEls[0]?.url === newURL,
      "An edited URL is displayed in the active search"
    );
    await updateURL(second.guid, "https://example.net/no-longer-matches");
    await TestUtils.waitForCondition(
      () => component.searchResults.length === 0,
      "Changing the URL removes a bookmark that no longer matches"
    );
    Assert.equal(
      component.searchQuery,
      "example.org",
      "Editing a result preserves the user's search"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove([first.guid, second.guid]);
  }
});
