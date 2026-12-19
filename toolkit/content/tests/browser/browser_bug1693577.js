/*
 * Input edit menus must expose the triggering node even when they are
 * supplied by the document's global edit-menu overlay.
 */

const { BookmarksTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/BookmarksTestUtils.sys.mjs"
);

add_task(async function test_search_input_popupshowing() {
  const { component, contentWindow } =
    await BookmarksTestUtils.showBookmarks(window);
  await component.searchInput.updateComplete;
  const input = component.searchInput.inputEl;
  const showing = BrowserTestUtils.waitForEvent(contentWindow, "popupshowing");
  try {
    EventUtils.synthesizeMouseAtCenter(
      input,
      { type: "contextmenu", button: 2 },
      contentWindow
    );
    const event = await showing;
    Assert.equal(
      event.target.triggerNode?.localName,
      "bookmarks-tree",
      "The global edit menu retains the triggering management component"
    );
    const popup = event.target;
    if (popup.state !== "open") {
      await BrowserTestUtils.waitForPopupEvent(popup, "shown");
    }
    const hidden = BrowserTestUtils.waitForPopupEvent(popup, "hidden");
    popup.hidePopup();
    await hidden;
  } finally {
    BookmarksTestUtils.close(window);
  }
});
