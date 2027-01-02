/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PREF_MITM_PRIMING = "security.certerrors.mitm.priming.enabled";
const PREF_MITM_PRIMING_ENDPOINT = "security.certerrors.mitm.priming.endpoint";
const PREF_MITM_CANARY_ISSUER = "security.pki.mitm_canary_issuer";

const UNKNOWN_ISSUER = "https://untrusted.example.com";

add_task(async function test_mitmPriming() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [PREF_MITM_PRIMING, true],
      [PREF_MITM_PRIMING_ENDPOINT, UNKNOWN_ISSUER],
    ],
    clear: [[PREF_MITM_CANARY_ISSUER]],
  });

  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "about:blank"
  );
  const browser = tab.linkedBrowser;
  let loads = 0;
  const removeListener = BrowserTestUtils.addContentEventListener(
    browser,
    "AboutNetErrorLoad",
    () => ++loads,
    { capture: false, wantUntrusted: true }
  );
  try {
    BrowserTestUtils.startLoadingURIString(browser, UNKNOWN_ISSUER);
    await TestUtils.waitForCondition(
      () => loads >= 2,
      "The canary request reloads the failed connection"
    );
    Assert.equal(
      Services.prefs.getStringPref(PREF_MITM_CANARY_ISSUER),
      "CN=Unknown CA"
    );
    await SpecialPowers.spawn(browser, [], async () => {
      const doc = content.document;
      const failure = doc.wrappedJSObject.getFailedCertSecurityInfo();
      Assert.equal(failure.errorCodeString, "MOZILLA_PKIX_ERROR_MITM_DETECTED");
      Assert.equal(failure.issuerCommonName, "Unknown CA");
      const card = doc.querySelector("net-error-card").wrappedJSObject;
      await card.getUpdateComplete();
      Assert.equal(
        JSON.parse(card.errorIntro.dataset.l10nArgs).mitm,
        failure.issuerCommonName,
        "The warning identifies the intercepting issuer"
      );
      card.advancedButton.click();
      await card.getUpdateComplete();
      Assert.equal(
        JSON.parse(card.errorCode.dataset.l10nArgs).error,
        failure.errorCodeString,
        "The advanced panel identifies the intercepted connection"
      );
      Assert.equal(
        JSON.parse(card.whatCanYouDo.dataset.l10nArgs).mitm,
        failure.issuerCommonName,
        "The recovery advice refers to the same issuer"
      );
    });
  } finally {
    removeListener();
    BrowserTestUtils.removeTab(tab);
    Services.prefs.clearUserPref(PREF_MITM_CANARY_ISSUER);
    await SpecialPowers.popPrefEnv();
  }
});
