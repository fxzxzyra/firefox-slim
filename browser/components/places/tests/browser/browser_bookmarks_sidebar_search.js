/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */
"use strict";

add_task(async function test_management_search_matches_bookmark_data() {
  const folder = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Search fixtures",
  });
  const first = await PlacesUtils.bookmarks.insert({
    parentGuid: folder.guid,
    title: "Orchard apple",
    url: "https://example.com/orchard-search",
  });
  const second = await PlacesUtils.bookmarks.insert({
    parentGuid: folder.guid,
    title: "Orchard pear",
    url: "https://example.org/pear-search",
  });
  const tag = "orchard-label-fixture";
  PlacesUtils.tagging.tagURI(first.url.URI, [tag]);
  PlacesUtils.tagging.tagURI(second.url.URI, [tag]);
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const assertResults = async (query, expected) => {
      component.searchInput.focus();
      EventUtils.synthesizeKey("a", { accelKey: true }, contentWindow);
      EventUtils.sendString(query, contentWindow);
      await TestUtils.waitForCondition(
        () =>
          component.searchQuery === query &&
          component.searchResults.length === expected.length &&
          expected.every(bookmark =>
            component.searchResults.some(node => node.guid === bookmark.guid)
          ),
        "Search returns the expected bookmarks"
      );
    };

    await assertResults("apple", [first]);
    await assertResults("pear-search", [second]);
    await assertResults(tag, [first, second]);
    await assertResults("orchard apple", [first]);
    await PlacesUtils.bookmarks.update({
      guid: first.guid,
      title: "Orchard apple updated",
    });
    await TestUtils.waitForCondition(
      () => component.searchResults[0]?.title === "Orchard apple updated",
      "Matching search results reflect bookmark edits"
    );
    await assertResults("pear-search", [second]);
    await assertResults(tag, [first, second]);
    PlacesUtils.tagging.untagURI(second.url.URI, [tag]);
    await TestUtils.waitForCondition(
      () =>
        component.searchResults.length === 1 &&
        component.searchResults[0].guid === first.guid,
      "Removing a tag updates an active search"
    );
    PlacesUtils.tagging.untagURI(first.url.URI, [tag]);
    await TestUtils.waitForCondition(
      () => component.searchResults.length === 0,
      "An active tag search loses its final match"
    );
    PlacesUtils.tagging.tagURI(second.url.URI, [tag]);
    await TestUtils.waitForCondition(
      () =>
        component.searchResults.length === 1 &&
        component.searchResults[0].guid === second.guid,
      "Adding a tag updates an active search"
    );
  } finally {
    BookmarksTestUtils.close(window);
    PlacesUtils.tagging.untagURI(first.url.URI, [tag]);
    PlacesUtils.tagging.untagURI(second.url.URI, [tag]);
    await PlacesUtils.bookmarks.remove(folder.guid);
  }
});

add_task(async function test_pending_search_cannot_restore_cleared_results() {
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    title: "Pending search fixture",
    url: "https://example.com/pending-search",
  });
  try {
    const { component } = await BookmarksTestUtils.showBookmarks(window);
    const pending = component.onSearchQuery({ detail: { query: "pending" } });
    await component.onSearchQuery({ detail: { query: "" } });
    await pending;
    Assert.equal(component.searchQuery, "", "Search remains cleared");
    Assert.equal(
      component.searchResults.length,
      0,
      "An earlier query cannot repopulate cleared search results"
    );

    const oldSearch = component.onSearchQuery({ detail: { query: "pending" } });
    await component.showInFolder(bookmark.guid);
    await oldSearch;
    Assert.equal(component.searchQuery, "", "Show in Folder exits search");
    Assert.equal(
      component.searchResults.length,
      0,
      "A pending query cannot restore results after Show in Folder"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
  }
});
