/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function decodeBackground(element, win) {
  const url = win
    .getComputedStyle(element)
    .backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
  Assert.ok(url, "The bookmark has a favicon image source");
  const image = new win.Image();
  image.src = url;
  await image.decode();
  await window.promiseDocumentFlushed(() => {});
  return url;
}

add_task(async function test_bookmark_favicons_update_in_retained_views() {
  const pageURI = Services.io.newURI("https://places.test/");
  const iconURI = Services.io.newURI(
    "http://mochi.test:8888/browser/browser/components/places/tests/browser/favicon-normal16.png"
  );
  const toolbar = document.getElementById("PersonalToolbar");
  const wasCollapsed = toolbar.collapsed;
  await promiseSetToolbarVisibility(toolbar, true);
  const bookmark = await PlacesUtils.bookmarks.insert({
    url: pageURI,
    title: "Favicon update fixture",
    index: 0,
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
  });
  try {
    const { component, contentWindow } =
      await BookmarksTestUtils.showBookmarks(window);
    const row = await BookmarksTestUtils.revealItem(component, bookmark.guid);
    await row.updateComplete;
    const icon = row.shadowRoot.getElementById("fxview-tab-row-favicon");
    await decodeBackground(icon, contentWindow);
    await TestUtils.waitForCondition(() =>
      getToolbarNodeForItemGuid(bookmark.guid)
    );
    const toolbarElement = getToolbarNodeForItemGuid(bookmark.guid);
    const beforeToolbar = TestUtils.screenshotArea(toolbarElement, window);
    const initialImage = contentWindow.getComputedStyle(icon).backgroundImage;
    const beforeManagement = TestUtils.screenshotArea(icon, contentWindow);

    const dataURL = await PlacesTestUtils.getFaviconDataURLFromNetwork(iconURI);
    const changed = PlacesTestUtils.waitForNotification(
      "favicon-changed",
      events => events.some(event => event.url === pageURI.spec)
    );
    await PlacesTestUtils.setFaviconForPage(pageURI, iconURI, dataURL);
    await changed;
    await TestUtils.waitForCondition(
      () =>
        contentWindow.getComputedStyle(icon).backgroundImage !== initialImage,
      "The visible management row receives the changed favicon"
    );
    await decodeBackground(icon, contentWindow);
    await TestUtils.waitForCondition(
      () => beforeManagement !== TestUtils.screenshotArea(icon, contentWindow),
      "The management favicon actually repaints"
    );
    await TestUtils.waitForCondition(
      () => beforeToolbar !== TestUtils.screenshotArea(toolbarElement, window),
      "The toolbar favicon actually repaints"
    );
    await PlacesUtils.favicons.expireFaviconsForPage(pageURI);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="green"/></svg>';
    const svgData = "data:image/svg+xml;base64," + btoa(svg);
    await PlacesTestUtils.setFaviconForPage(
      pageURI,
      "https://places.test/icon.svg",
      svgData
    );
    await TestUtils.waitForCondition(() =>
      contentWindow
        .getComputedStyle(icon)
        .backgroundImage.includes("moz-remote-image:")
    );
    const displayed = new URL(await decodeBackground(icon, contentWindow));
    Assert.equal(
      displayed.protocol,
      "moz-remote-image:",
      "SVG is decoded in isolation"
    );
    Assert.equal(
      displayed.searchParams.get("url"),
      svgData,
      "The updated bookmark icon is displayed"
    );
    Assert.equal(
      row.guid,
      bookmark.guid,
      "The favicon update preserves the rendered bookmark's identity"
    );
  } finally {
    BookmarksTestUtils.close(window);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
    await PlacesUtils.history.clear();
    await promiseSetToolbarVisibility(toolbar, !wasCollapsed);
  }
});
