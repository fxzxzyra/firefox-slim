/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_contentEncodingError_withoutResponse() {
  const { browser, tab } = await loadNetErrorPage(
    "contentEncodingError",
    "example.com"
  );
  try {
    await checkNetErrorPage(browser, "contentEncodingError");
    await SpecialPowers.spawn(browser, [], () => {
      const card =
        content.document.querySelector("net-error-card").wrappedJSObject;
      Assert.ok(
        !card.responseStatusLabel,
        "No status is displayed without an HTTP response"
      );
    });
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_contentEncodingError_http_response_status() {
  const url =
    "https://example.com/browser/browser/base/content/test/browser-about/invalid_content_encoding.sjs";
  const tab = await openErrorPage(url);
  try {
    await checkNetErrorPage(tab.linkedBrowser, "contentEncodingError");
    await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
      const doc = content.document;
      const failure = doc.wrappedJSObject.getNetErrorInfo();
      Assert.equal(failure.responseStatus, 500);
      Assert.equal(failure.responseStatusText, "Internal Server Error");
      const card = doc.querySelector("net-error-card").wrappedJSObject;
      await ContentTaskUtils.waitForCondition(
        () =>
          card.responseStatusLabel?.textContent.includes(
            String(failure.responseStatus)
          ) &&
          card.responseStatusLabel.textContent.includes(
            failure.responseStatusText
          ),
        "The server status and reason remain visible after decoding fails"
      );
    });
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});
