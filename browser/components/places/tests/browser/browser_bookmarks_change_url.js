/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/*
 * Test that bookmark URL edits update the tree, including filtered results.
 */

const TEST_URLS = ["https://example.com/", "https://example.org/"];

add_setup(async function () {
  await PlacesUtils.bookmarks.eraseEverything();

  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function basic() {
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: TEST_URLS[0],
  });
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: TEST_URLS[1],
  });

  await withSidebarTree("bookmarks", async function (tree) {
    tree.place = `place:parent=${PlacesUtils.bookmarks.toolbarGuid}`;

    info("Check the initial content");
    Assert.equal(tree.view.rowCount, 2);
    assertRow(tree, 0, TEST_URLS[0]);
    assertRow(tree, 1, TEST_URLS[1]);

    info("Check the url");
    const newURL = `${TEST_URLS[0]}/?test`;
    await updateURL(newURL, tree);

    info("Check the update");
    Assert.equal(tree.view.rowCount, 2);
    assertRow(tree, 0, newURL);
    assertRow(tree, 1, TEST_URLS[1]);
  });

  await PlacesUtils.bookmarks.eraseEverything();
});

add_task(async function whileFiltering() {
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: TEST_URLS[0],
  });
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    url: TEST_URLS[1],
  });

  await withSidebarTree("bookmarks", async function (tree) {
    tree.place = `place:parent=${PlacesUtils.bookmarks.toolbarGuid}`;

    info("Check the initial content");
    Assert.equal(tree.view.rowCount, 2);
    assertRow(tree, 0, TEST_URLS[0]);
    assertRow(tree, 1, TEST_URLS[1]);

    info("Filter by search chars");
    tree.applyFilter("org", PlacesUtils.bookmarks.userContentRoots);
    Assert.equal(tree.view.rowCount, 1);
    assertRow(tree, 0, TEST_URLS[1]);

    info("Check the url");
    const newURL = `${TEST_URLS[1]}/?test`;
    await updateURL(newURL, tree);

    info("Check the update");
    Assert.equal(tree.view.rowCount, 1);
    assertRow(tree, 0, newURL);
  });

  await PlacesUtils.bookmarks.eraseEverything();
});

async function updateURL(newURL, tree) {
  tree.selectNode(tree.view.nodeForTreeIndex(0));
  const promiseUrlChange = PlacesTestUtils.waitForNotification(
    "bookmark-url-changed",
    () => true
  );
  await withBookmarksDialog(
    false,
    () => tree.controller.doCommand("placesCmd_show:info"),
    async dialog => {
      fillBookmarkTextField("editBMPanel_locationField", newURL, dialog);
      dialog.document.getElementById("bookmarkpropertiesdialog").acceptDialog();
    }
  );
  await promiseUrlChange;
}

function assertRow(tree, targeRow, expectedUrl) {
  const url = tree.view.nodeForTreeIndex(targeRow).uri;
  Assert.equal(url, expectedUrl, "URL is correct");
}
