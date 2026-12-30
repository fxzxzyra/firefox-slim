/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const HTTP_ERROR_URL =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "http_error.sjs";

async function checkSecureConnection() {
  const shown = BrowserTestUtils.waitForEvent(
    window,
    "popupshown",
    true,
    event => event.target.id == "trustpanel-popup"
  );
  document.getElementById("trust-icon-container").click();
  const { target: popup } = await shown;
  is(
    popup.getAttribute("connection"),
    "secure",
    "HTTP errors preserve HTTPS security"
  );
  const hidden = BrowserTestUtils.waitForEvent(popup, "popuphidden");
  PanelMultiView.hidePopup(popup);
  await hidden;
}

async function checkHttpError(status, reason, length) {
  const url = HTTP_ERROR_URL + "?" + status + (length ? "&" + length : "");
  info("Checking " + url);
  const tab = await openErrorPage(url);
  try {
    await checkSecureConnection();
    await SpecialPowers.spawn(
      tab.linkedBrowser,
      [status, reason],
      async (code, text) => {
        const doc = content.document;
        Assert.ok(
          doc.documentURI.startsWith("about:neterror"),
          "Empty HTTP error opens the error page"
        );
        const card = doc.querySelector("net-error-card")?.wrappedJSObject;
        if (card) {
          await card.getUpdateComplete();
        }
        const label = card
          ? card.shadowRoot.getElementById("error-intro")
          : doc.getElementById("response-status-label");
        const args = JSON.parse(label.getAttribute("data-l10n-args"));
        Assert.equal(
          args.responsestatus,
          code,
          "Status reaches the error page"
        );
        Assert.equal(
          args.responsestatustext,
          text,
          "Server reason reaches the error page"
        );
        if (card) {
          Assert.equal(
            args.hostname,
            "example.com",
            "The error identifies the affected host"
          );
        }
        const retry = card
          ? card.tryAgainButton
          : doc.getElementById("neterrorTryAgainButton");
        Assert.ok(
          retry?.checkVisibility() && !retry.disabled,
          "Retry is available"
        );
      }
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_binaryHttpErrors() {
  await checkHttpError(404, "Not Found");
  await checkHttpError(500, "Internal Server Error");
});

add_task(async function test_emptyHttpErrors() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.http.blank_page_with_error_response.enabled", false]],
  });
  try {
    for (const length of ["0", "missing", "100"]) {
      await checkHttpError(400, "Bad Request", length);
      await checkHttpError(503, "Service Unavailable", length);
    }

    await BrowserTestUtils.withNewTab(
      "view-source:" + HTTP_ERROR_URL + "?503&0",
      browser =>
        SpecialPowers.spawn(browser, [], () => {
          Assert.ok(
            !content.document.documentURI.startsWith("about:neterror"),
            "View source bypasses the error page"
          );
        })
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
