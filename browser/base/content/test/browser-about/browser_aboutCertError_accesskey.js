/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const BAD_CERT = "https://expired.example.com/";
const UNKNOWN_ISSUER = "https://self-signed.example.com";
const DNS_NOT_FOUND = "https://nonexistent-domain-for-testing.invalid/";

add_setup(async function () {
  await setSecurityCertErrorsFeltPrivacyToTrue();
  await SpecialPowers.pushPrefEnv({
    set: [["browser.netError.searchCTA.enabled", false]],
  });
});

add_task(async function test_errorPageAccessKeys() {
  for (const { url, buttons, openAdvanced } of [
    { url: BAD_CERT, buttons: ["returnButton"] },
    {
      url: UNKNOWN_ISSUER,
      buttons: ["returnButton", "exceptionButton"],
      openAdvanced: true,
    },
    { url: DNS_NOT_FOUND, buttons: ["tryAgainButton"] },
  ]) {
    const tab = await openErrorPage(url);
    try {
      await checkErrorPageAccessKeys(tab.linkedBrowser, buttons, {
        openAdvanced,
      });
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
});
