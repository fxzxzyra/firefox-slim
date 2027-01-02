/*
 * Bug 1253771 - check mixed content blocking in combination with overriden certificates
 */

"use strict";

// Revealing the advanced panel is gated behind ten animation frames, and frame
// callbacks are throttled to 1Hz while the window is occluded.
requestLongerTimeout(2);

const MIXED_CONTENT_URL =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://self-signed.example.com"
  ) + "test-mixedcontent-securityerrors.html";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["security.dialog_enable_delay", 0]],
  });
});

async function checkCertificateException() {
  await withSecurityView(window, popup => {
    ok(
      BrowserTestUtils.isVisible(
        popup.querySelector("#trustpanel-security-cert-exception-overridden")
      ),
      "Overridden certificate warning is visible"
    );
    ok(
      BrowserTestUtils.isVisible(
        popup.querySelector("#trustpanel-security-remove-cert-exception")
      ),
      "The exception can be revoked"
    );
  });
}

add_task(async function checkMixedContentCertOverride() {
  let tab;
  try {
    tab = await BrowserTestUtils.openNewForegroundTab(gBrowser);
    const browser = tab.linkedBrowser;
    await addCertificateException(browser, MIXED_CONTENT_URL);
    await checkCertificateException();

    // check that a warning is shown even without mixed content
    await BrowserTestUtils.loadURIString({
      browser,
      uriString: "https://self-signed.example.com/",
    });
    await checkCertificateException();
  } finally {
    // remove cert exception
    let certOverrideService = Cc[
      "@mozilla.org/security/certoverride;1"
    ].getService(Ci.nsICertOverrideService);
    certOverrideService.clearValidityOverride(
      "self-signed.example.com",
      -1,
      {}
    );
    if (tab) {
      BrowserTestUtils.removeTab(tab);
    }
  }
});
