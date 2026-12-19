/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

function fakeOpenPopup(aPopup) {
  var popupEvent = document.createEvent("MouseEvent");
  popupEvent.initMouseEvent(
    "popupshowing",
    true,
    true,
    window,
    0,
    0,
    0,
    0,
    0,
    false,
    false,
    false,
    false,
    0,
    null
  );
  aPopup.dispatchEvent(popupEvent);
}

function getNodeForToolbarItem(itemGuid, validator) {
  var placesToolbarItems = document.getElementById("PlacesToolbarItems");

  function findNode(aContainer) {
    var children = aContainer.children;
    for (var i = 0, staticNodes = 0; i < children.length; i++) {
      var child = children[i];

      // Is this a Places node?
      if (!child._placesNode) {
        staticNodes++;
        continue;
      }

      if (child._placesNode.bookmarkGuid == itemGuid) {
        let valid = validator ? validator(child) : true;
        return [child._placesNode, i - staticNodes, valid];
      }

      // Don't search in queries, they could contain our item in a
      // different position.  Search only folders
      if (PlacesUtils.nodeIsFolderOrShortcut(child._placesNode)) {
        var popup = child.menupopup;
        popup.openPopup();
        var foundNode = findNode(popup);
        popup.hidePopup();
        if (foundNode[0] != null) {
          return foundNode;
        }
      }
    }
    return [null, null];
  }

  return findNode(placesToolbarItems);
}

/**
 * Get places node and index for an itemGuid in bookmarks menu view.
 *
 * @param {string} itemGuid
 *        item guid of the item to search.
 * @param {Function} validator
 *        function to check validity of the found node element.
 * @returns {Array}
 *        [node, index] or [null, null] if not found.
 */
function getNodeForMenuItem(itemGuid, validator) {
  var menu = document.getElementById("bookmarksMenu");

  function findNode(aContainer) {
    var children = aContainer.children;
    for (var i = 0, staticNodes = 0; i < children.length; i++) {
      var child = children[i];

      // Is this a Places node?
      if (!child._placesNode) {
        staticNodes++;
        continue;
      }

      if (child._placesNode.bookmarkGuid == itemGuid) {
        let valid = validator ? validator(child) : true;
        return [child._placesNode, i - staticNodes, valid];
      }

      // Don't search in queries, they could contain our item in a
      // different position.  Search only folders
      if (PlacesUtils.nodeIsFolderOrShortcut(child._placesNode)) {
        var popup = child.lastElementChild;
        fakeOpenPopup(popup);
        var foundNode = findNode(popup);

        child.open = false;
        if (foundNode[0] != null) {
          return foundNode;
        }
      }
    }
    return [null, null, false];
  }

  return findNode(menu.lastElementChild);
}

function findPhysicalFolder(node, guid) {
  if (node.guid === guid) {
    return node;
  }
  if (node.isPlaceContainer) {
    return null;
  }
  for (const child of node.children ?? []) {
    const found = findPhysicalFolder(child, guid);
    if (found) {
      return found;
    }
  }
  return null;
}

add_task(async function test_live_updates_in_retained_bookmark_views() {
  const toolbar = document.getElementById("PersonalToolbar");
  const wasCollapsed = toolbar.collapsed;
  await promiseSetToolbarVisibility(toolbar, true);
  fakeOpenPopup(document.getElementById("bookmarksMenuPopup"));
  const { component } = await BookmarksTestUtils.showBookmarks(window);
  try {
    for (const rootGuid of [
      PlacesUtils.bookmarks.toolbarGuid,
      PlacesUtils.bookmarks.menuGuid,
      PlacesUtils.bookmarks.unfiledGuid,
    ]) {
      const folder = await PlacesUtils.bookmarks.insert({
        parentGuid: rootGuid,
        index: 0,
        type: PlacesUtils.bookmarks.TYPE_FOLDER,
        title: "Live folder fixture",
      });
      let nativeView = null;
      if (rootGuid === PlacesUtils.bookmarks.toolbarGuid) {
        nativeView = getNodeForToolbarItem;
      } else if (rootGuid === PlacesUtils.bookmarks.menuGuid) {
        nativeView = getNodeForMenuItem;
      }
      const check = async (parentGuid, expected) => {
        await TestUtils.waitForCondition(() => {
          const children =
            findPhysicalFolder(component.bookmarks, parentGuid)?.children ?? [];
          return (
            children.length === expected.length &&
            expected.every(
              (item, index) =>
                children[index].guid === item.guid &&
                (item.type === PlacesUtils.bookmarks.TYPE_SEPARATOR ||
                  children[index].title === item.title)
            )
          );
        }, "Management receives the current physical folder contents and order");
        const element = await BookmarksTestUtils.revealItem(
          component,
          parentGuid
        );
        if (expected.length) {
          const details = element.closest("details");
          await BookmarksTestUtils.openFolder(details);
          const list = details.querySelector("bookmark-list");
          await TestUtils.waitForCondition(
            () =>
              expected.every(item => {
                const node = list.shadowRoot.querySelector(
                  `[data-guid="${item.guid}"]`
                );
                return (
                  node &&
                  (item.type !== PlacesUtils.bookmarks.TYPE_BOOKMARK ||
                    item.url.href.startsWith("place:") ||
                    (node.title === item.title && node.url === item.url.href))
                );
              }),
            "Rendered rows receive the current bookmark data"
          );
          Assert.deepEqual(
            [...list.shadowRoot.querySelectorAll("[data-guid]")].map(
              node => node.dataset.guid
            ),
            expected.map(item => item.guid),
            "Rendered management rows preserve database order"
          );
          for (const item of expected) {
            if (
              item.type === PlacesUtils.bookmarks.TYPE_BOOKMARK &&
              !item.url.href.startsWith("place:")
            ) {
              const row = list.shadowRoot.querySelector(
                `[data-guid="${item.guid}"]`
              );
              Assert.equal(
                row.title,
                item.title,
                "A live bookmark row displays its updated title"
              );
              Assert.equal(
                row.url,
                item.url.href,
                "A live bookmark row uses its current URL"
              );
            }
          }
        } else {
          Assert.ok(
            element.classList.contains("bookmark-folder-label"),
            "An emptied folder becomes an empty folder row"
          );
        }
        if (nativeView) {
          for (const [index, item] of expected.entries()) {
            const [node, actualIndex, valid] = nativeView(
              item.guid,
              elementNode =>
                item.type === PlacesUtils.bookmarks.TYPE_SEPARATOR ||
                elementNode.getAttribute("label") === item.title
            );
            Assert.ok(
              node,
              "The retained quick-access view contains the changed bookmark item"
            );
            Assert.equal(
              actualIndex,
              index,
              "The quick-access view preserves physical order"
            );
            Assert.ok(
              valid,
              "The quick-access view displays current bookmark data"
            );
          }
        }
      };
      try {
        const first = await PlacesUtils.bookmarks.insert({
          parentGuid: folder.guid,
          title: "Live bookmark",
          url: "https://example.com/live-first",
        });
        await check(folder.guid, [first]);
        const query = await PlacesUtils.bookmarks.insert({
          parentGuid: folder.guid,
          title: "Live query",
          url: "place:queryType=1&terms=absent-live-query-result",
        });
        const separator = await PlacesUtils.bookmarks.insert({
          parentGuid: folder.guid,
          type: PlacesUtils.bookmarks.TYPE_SEPARATOR,
        });
        const nested = await PlacesUtils.bookmarks.insert({
          parentGuid: folder.guid,
          type: PlacesUtils.bookmarks.TYPE_FOLDER,
          title: "Nested live folder",
        });
        await check(folder.guid, [first, query, separator, nested]);
        const leaf = await PlacesUtils.bookmarks.insert({
          parentGuid: nested.guid,
          title: "Nested live bookmark",
          url: "https://example.com/live-nested",
        });
        await check(nested.guid, [leaf]);
        const renamed = await PlacesUtils.bookmarks.update({
          guid: first.guid,
          title: "Updated bookmark title",
          url: "https://example.com/live-updated",
        });
        const renamedQuery = await PlacesUtils.bookmarks.update({
          guid: query.guid,
          title: "Updated query title",
        });
        const renamedFolder = await PlacesUtils.bookmarks.update({
          guid: nested.guid,
          title: "Updated folder title",
        });
        await check(folder.guid, [
          renamed,
          renamedQuery,
          separator,
          renamedFolder,
        ]);
        const moved = await PlacesUtils.bookmarks.update({
          guid: leaf.guid,
          parentGuid: folder.guid,
          index: 0,
        });
        await check(folder.guid, [
          moved,
          renamed,
          renamedQuery,
          separator,
          renamedFolder,
        ]);
        await check(nested.guid, []);
        await PlacesUtils.bookmarks.remove([
          moved.guid,
          renamedQuery.guid,
          separator.guid,
        ]);
        await check(folder.guid, [renamed, renamedFolder]);
      } finally {
        await PlacesUtils.bookmarks.remove(folder.guid);
      }
    }
  } finally {
    BookmarksTestUtils.close(window);
    await promiseSetToolbarVisibility(toolbar, !wasCollapsed);
  }
});
