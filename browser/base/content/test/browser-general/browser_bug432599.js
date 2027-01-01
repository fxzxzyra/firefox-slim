/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function () {
  const TEST_URL = "data:text/plain,Content";

  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, TEST_URL);
  registerCleanupFunction(async () => {
    await BrowserTestUtils.removeTab(tab);
    await PlacesUtils.bookmarks.eraseEverything();
  });

  // Changing the location causes the star to asynchronously update, thus wait
  // for it to be in a stable state before proceeding.
  await TestUtils.waitForCondition(
    () => BookmarkingUI.status == BookmarkingUI.STATUS_UNSTARRED
  );

  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: TEST_URL,
    title: "Bug 432599 Test",
  });
  Assert.equal(
    BookmarkingUI.status,
    BookmarkingUI.STATUS_STARRED,
    "The star state should be starred"
  );

  const panel = StarUI.panel;
  const pressShortcut = () => EventUtils.synthesizeKey("d", { accelKey: true });
  for (const openPanel of [
    () => EventUtils.synthesizeMouseAtCenter(BookmarkingUI.star, {}),
    () =>
      EventUtils.synthesizeMouseAtCenter(BookmarkingUI.star, { clickCount: 2 }),
    pressShortcut,
    () => {
      pressShortcut();
      pressShortcut();
    },
  ]) {
    const shown = promisePopupShown(panel);
    openPanel();
    await shown;

    Assert.equal(
      document.getElementById("editBMPanel_namePicker").value,
      bookmark.title,
      "The editor loads the existing bookmark"
    );
    Assert.ok(
      BrowserTestUtils.isVisible(
        document.getElementById("editBookmarkPanelRemoveButton")
      ),
      "The existing bookmark can be removed"
    );

    const hidden = promisePopupHidden(panel);
    EventUtils.synthesizeKey("KEY_Escape");
    await hidden;

    const guids = [];
    await PlacesUtils.bookmarks.fetch({ url: TEST_URL }, item =>
      guids.push(item.guid)
    );
    Assert.deepEqual(
      guids,
      [bookmark.guid],
      "Only the original bookmark remains"
    );
    Assert.equal(BookmarkingUI.status, BookmarkingUI.STATUS_STARRED);
  }
});
