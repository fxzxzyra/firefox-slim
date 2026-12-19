/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test_retained_places_controller_moveability() {
  await ensureBookmarksToolbarIsVisibleAndPopulated();
  const controller =
    document.getElementById("PlacesToolbar")._placesView.controller;
  const root = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    type: PlacesUtils.bookmarks.TYPE_FOLDER,
    title: "Moveability fixtures",
  });
  const results = [];
  const getNode = async guid => {
    const bookmark = await PlacesUtils.bookmarks.fetch(guid);
    const result = PlacesUtils.getFolderContents(
      bookmark.parentGuid,
      false,
      true
    );
    results.push(result);
    for (let index = 0; index < result.root.childCount; index++) {
      const node = result.root.getChild(index);
      if (node.bookmarkGuid === guid) {
        return node;
      }
    }
    throw new Error(`Missing bookmark result: ${guid}`);
  };
  const url = Services.io.newURI("https://example.com/moveability-fixture");
  const tag = "moveability-tag-fixture";
  try {
    const folder = await PlacesUtils.bookmarks.insert({
      parentGuid: root.guid,
      type: PlacesUtils.bookmarks.TYPE_FOLDER,
      title: "Movable folder",
    });
    Assert.ok(
      controller.canMoveNode(await getNode(folder.guid)),
      "A regular folder can be moved"
    );
    const shortcut = await PlacesUtils.bookmarks.insert({
      parentGuid: root.guid,
      title: "Folder shortcut",
      url: `place:parent=${folder.guid}`,
    });
    const shortcutNode = await getNode(shortcut.guid);
    Assert.equal(
      PlacesUtils.getConcreteItemGuid(shortcutNode),
      folder.guid,
      "The shortcut resolves to its target folder"
    );
    Assert.ok(
      controller.canMoveNode(shortcutNode),
      "A user-created folder shortcut can be moved"
    );
    const bookmark = await PlacesUtils.bookmarks.insert({
      parentGuid: root.guid,
      url,
    });
    const query = await PlacesUtils.bookmarks.insert({
      parentGuid: root.guid,
      title: "Saved query",
      url: "place:terms=moveability-fixture",
    });
    Assert.ok(
      controller.canMoveNode(await getNode(query.guid)),
      "A saved query bookmark can be moved"
    );
    PlacesUtils.tagging.tagURI(url, [tag]);
    const tagQuery = PlacesUtils.history.getNewQuery();
    const tagOptions = PlacesUtils.history.getNewQueryOptions();
    tagOptions.resultType = tagOptions.RESULTS_AS_TAGS_ROOT;
    const tagResult = PlacesUtils.history.executeQuery(tagQuery, tagOptions);
    results.push(tagResult);
    tagResult.root.containerOpen = true;
    const tagNode = [...Array(tagResult.root.childCount).keys()]
      .map(index => tagResult.root.getChild(index))
      .find(node => node.title === tag);
    Assert.ok(
      tagNode,
      "The tag query produces the fixture's virtual container"
    );
    Assert.ok(
      !controller.canMoveNode(tagNode),
      "A virtual tag container cannot be moved as a bookmark"
    );
    Assert.ok(
      controller.canMoveNode(await getNode(bookmark.guid)),
      "An ordinary tagged bookmark can be moved"
    );
    for (const guid of [
      PlacesUtils.bookmarks.menuGuid,
      PlacesUtils.bookmarks.unfiledGuid,
      PlacesUtils.bookmarks.toolbarGuid,
    ]) {
      Assert.ok(
        !controller.canMoveNode(await getNode(guid)),
        "Special roots cannot be moved"
      );
      const rootShortcut = await PlacesUtils.bookmarks.insert({
        parentGuid: root.guid,
        title: "Root shortcut",
        url: `place:parent=${guid}`,
      });
      Assert.ok(
        controller.canMoveNode(await getNode(rootShortcut.guid)),
        "A user-created shortcut to a root can be moved"
      );
    }
  } finally {
    for (const result of results) {
      result.root.containerOpen = false;
    }
    PlacesUtils.tagging.untagURI(url, [tag]);
    await PlacesUtils.bookmarks.remove(root.guid);
  }
});
