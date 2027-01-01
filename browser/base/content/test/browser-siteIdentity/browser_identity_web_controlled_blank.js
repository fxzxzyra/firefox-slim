/*
 * This work is marked with CC0 1.0. To view a copy of this license,
 * visit http://creativecommons.org/publicdomain/zero/1.0
 *
 *
 * Tests for correct behaviour of web-controlled about:blank pages in the Trust Panel.
 * Getting into a testable state is different enough that we test all the behaviors here
 * separately, rather than with the usual (secure, insecure, etc.) cases
 */

const TEST_HOST = "example.com";
const TEST_ORIGIN = "https://" + TEST_HOST;
const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  TEST_ORIGIN
);
const LOCALHOST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "http://127.0.0.1:8888"
);
const TEST_URI = TEST_PATH + "test_web_controlled_blank.html";
const DUMMY_URI = LOCALHOST_PATH + "dummy_page.html";

// Open a new tab of `test_web_controlled_blank.html` and click
// an element with a particular ID to open an about:blank popup
// that is controlled by that first tab.
//
// Then test that the UI elements are all correct. And make sure
// we don't have anything odd going on after navigating away in the
// popup.
async function web_controlled_about_blank_helper(id_to_click) {
  // Open a new tab that will control about:blank pages
  await BrowserTestUtils.withNewTab(TEST_URI, async browser => {
    // Open a new popup by clicking the provided id_to_click from the content
    let popupWindowPromise = BrowserTestUtils.waitForNewWindow();
    await SpecialPowers.spawn(browser, [id_to_click], async function (id) {
      content.document.getElementById(id).click();
    });
    let popupWindow = await popupWindowPromise;

    try {
      await withSecurityView(popupWindow, popup => {
        is(
          popup.querySelector("#trustpanel-popup-host").value,
          TEST_HOST,
          "The blank page identifies the opener"
        );
        ok(
          BrowserTestUtils.isVisible(
            popup.querySelector('[when-connection="associated"]')
          ),
          "The security view identifies an associated page"
        );
      });

      const target = popupWindow.gBrowser.selectedBrowser;
      const loaded = BrowserTestUtils.browserLoaded(target, false, DUMMY_URI);
      await SpecialPowers.spawn(target, [DUMMY_URI], uri => {
        content.location = uri;
      });
      await loaded;

      await withSecurityView(popupWindow, popup => {
        is(
          popup.querySelector("#trustpanel-popup-host").value,
          "127.0.0.1:8888",
          "The new page identifies its own site"
        );
        ok(
          BrowserTestUtils.isHidden(
            popup.querySelector('[when-connection="associated"]')
          ),
          "The opener association is cleared"
        );
      });
    } finally {
      await BrowserTestUtils.closeWindow(popupWindow);
    }
  });
}

add_task(async function test_document_write() {
  await web_controlled_about_blank_helper("document_write");
});

add_task(async function test_innerHTML() {
  await web_controlled_about_blank_helper("innerhtml");
});
