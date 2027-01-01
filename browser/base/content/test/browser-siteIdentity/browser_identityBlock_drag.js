/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_URL =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "dummy_page.html?a=1&b=2";

async function checkDragData(page, iconId) {
  await BrowserTestUtils.withNewTab(page, async () => {
    let icon = document.getElementById(iconId);
    Assert.ok(BrowserTestUtils.isVisible(icon), "The drag source is visible");

    let dataTransfer = new DataTransfer();
    icon.dispatchEvent(
      new DragEvent("dragstart", { dataTransfer, bubbles: true })
    );

    let url = gBrowser.currentURI.displaySpec;
    Assert.equal(url, page, "The page URL is unchanged");
    Assert.equal(
      dataTransfer.getData("text/x-moz-url"),
      url + "\n" + gBrowser.contentTitle,
      "The Mozilla URL includes the page title"
    );
    Assert.equal(dataTransfer.getData("text/uri-list"), url);
    Assert.equal(dataTransfer.getData("text/plain"), url);

    let escapedURL = url.replaceAll("&", "&amp;");
    Assert.equal(
      dataTransfer.getData("text/html"),
      `<a href="${escapedURL}">${escapedURL}</a>`,
      "The HTML link escapes the URL"
    );
  });
}

add_task(async function test_drag_trust_icon() {
  await checkDragData(TEST_URL, "trust-icon-container");
});

add_task(async function test_drag_identity_icon() {
  await checkDragData("about:policies", "identity-icon-box");
});
