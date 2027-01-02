/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_certificateExceptions() {
  const tab = await openErrorPage("https://expired.example.com/");
  try {
    await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
      const doc = content.document;

      async function check(code, overridable, expectException, supportPage) {
        const element = doc.createElement("net-error-card");
        const card = element.wrappedJSObject;
        const failure = card.getErrorInfo();
        failure.errorCodeString = code;
        failure.errorIsOverridable = overridable;
        if (code == "MOZILLA_PKIX_ERROR_NOT_YET_VALID_CERTIFICATE") {
          failure.validNotBefore = failure.certValidityRangeNotBefore =
            Date.now() + 60000;
          failure.validNotAfter = failure.certValidityRangeNotAfter =
            Date.now() + 120000;
        }
        Cu.exportFunction(() => failure, card, { defineAs: "getErrorInfo" });
        doc.querySelector("net-error-card").replaceWith(element);
        await card.getUpdateComplete();
        card.advancedButton.click();
        await card.getUpdateComplete();

        Assert.ok(ContentTaskUtils.isVisible(card.advancedContainer), code);
        Assert.ok(
          ContentTaskUtils.isVisible(card.viewCertificate),
          code +
            " allows inspecting the certificate regardless of override policy"
        );
        Assert.equal(
          JSON.parse(card.errorCode.dataset.l10nArgs).error,
          code,
          "Details identify the failed certificate check"
        );
        if (expectException) {
          await ContentTaskUtils.waitForCondition(
            () =>
              ContentTaskUtils.isVisible(card.exceptionButton) &&
              !card.exceptionButton.disabled,
            code + " allows an exception after the warning"
          );
        } else {
          Assert.ok(!card.exceptionButton, code + " forbids an exception");
        }
        if (supportPage) {
          Assert.equal(
            card.learnMoreLink.getAttribute("support-page"),
            supportPage,
            code + " opens the relevant help"
          );
        }
      }

      const connectionHelp = "connection-not-secure";
      const overridableErrors = [
        ["SEC_ERROR_CA_CERT_INVALID", connectionHelp],
        ["MOZILLA_PKIX_ERROR_NOT_YET_VALID_CERTIFICATE", "time-errors"],
      ];
      for (const [code, help] of overridableErrors) {
        await check(code, true, true, help);
        await check(code, false, false, help);
      }

      const noUserFixErrors = [
        ["SEC_ERROR_REVOKED_CERTIFICATE", connectionHelp],
        ["SEC_ERROR_UNTRUSTED_ISSUER", connectionHelp],
        ["SEC_ERROR_UNKNOWN_CRITICAL_EXTENSION"],
        ["MOZILLA_PKIX_ERROR_INVALID_INTEGER_ENCODING"],
        ["MOZILLA_PKIX_ERROR_ISSUER_NO_LONGER_TRUSTED"],
        ["MOZILLA_PKIX_ERROR_KEY_PINNING_FAILURE"],
        ["MOZILLA_PKIX_ERROR_SIGNATURE_ALGORITHM_MISMATCH"],
        ["SEC_ERROR_BAD_DER"],
        ["SEC_ERROR_BAD_SIGNATURE"],
        ["SEC_ERROR_CERT_NOT_IN_NAME_SPACE"],
        ["SEC_ERROR_EXTENSION_VALUE_INVALID"],
        ["SEC_ERROR_INADEQUATE_CERT_TYPE"],
        ["SEC_ERROR_INADEQUATE_KEY_USAGE"],
        ["SEC_ERROR_INVALID_KEY"],
        ["SEC_ERROR_PATH_LEN_CONSTRAINT_INVALID"],
        ["SEC_ERROR_UNSUPPORTED_EC_POINT_FORM"],
        ["SEC_ERROR_UNSUPPORTED_ELLIPTIC_CURVE"],
        ["SEC_ERROR_UNSUPPORTED_KEYALG"],
        ["SEC_ERROR_UNTRUSTED_CERT"],
      ];
      for (const [code, help] of noUserFixErrors) {
        await check(code, false, false, help);
        await check(code, true, false, help);
      }
    });
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});
