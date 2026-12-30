/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const BAD_CERT = "https://expired.example.com/";
const BAD_STS_CERT =
  "https://badchain.include-subdomains.pinning.example.com:443";
const PREF_PERMANENT_OVERRIDE = "security.certerrors.permanentOverride";

const overrides = Cc["@mozilla.org/security/certoverride;1"].getService(
  Ci.nsICertOverrideService
);
const hostname = new URL(BAD_CERT).hostname;

async function checkException(useCard, permanent) {
  const tab = await openErrorPage(BAD_CERT);
  try {
    const browser = tab.linkedBrowser;
    const loaded = BrowserTestUtils.browserLoaded(browser, false, BAD_CERT);
    const bytes = await SpecialPowers.spawn(
      browser,
      [useCard],
      async cardEnabled => {
        const doc = content.document;
        const der =
          content.docShell.failedChannel.securityInfo.serverCert.getRawDER();
        let button;
        if (cardEnabled) {
          const card = doc.querySelector("net-error-card").wrappedJSObject;
          await card.getUpdateComplete();
          card.advancedButton.click();
          await card.getUpdateComplete();
          button = card.exceptionButton;
        } else {
          doc.getElementById("advancedButton").click();
          button = doc.getElementById("exceptionDialogButton");
        }
        await ContentTaskUtils.waitForCondition(
          () => ContentTaskUtils.isVisible(button) && !button.disabled,
          "The exception is available after the warning"
        );
        button.scrollIntoView();
        EventUtils.synthesizeMouseAtCenter(button, {}, content);
        return der;
      }
    );
    await loaded;
    await SpecialPowers.spawn(browser, [BAD_CERT], url => {
      Assert.equal(
        content.document.documentURI,
        url,
        "The failed page loads after granting an exception"
      );
    });

    const certdb = Cc["@mozilla.org/security/x509certdb;1"].getService(
      Ci.nsIX509CertDB
    );
    const temporary = {};
    Assert.ok(
      overrides.hasMatchingOverride(
        hostname,
        -1,
        {},
        certdb.constructX509(bytes),
        temporary
      ),
      "The exception matches the failed server certificate"
    );
    Assert.equal(
      temporary.value,
      !permanent,
      "The exception respects the persistence preference"
    );
  } finally {
    overrides.clearValidityOverride(hostname, -1, {});
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_exceptionPersistence() {
  for (const useCard of [false, true]) {
    for (const permanent of [false, true]) {
      await SpecialPowers.pushPrefEnv({
        set: [
          ["security.certerrors.felt-privacy-v1", useCard],
          [PREF_PERMANENT_OVERRIDE, permanent],
        ],
      });
      try {
        await checkException(useCard, permanent);
      } finally {
        await SpecialPowers.popPrefEnv();
      }
    }
  }
});

async function checkBlockedException(url, useCard, useFrame) {
  const tab = await openErrorPage(url, useFrame);
  try {
    const context = tab.linkedBrowser.browsingContext;
    await SpecialPowers.spawn(
      useFrame ? context.children[0] : context,
      [useCard, url == BAD_STS_CERT],
      async (cardEnabled, strict) => {
        const doc = content.document;
        if (cardEnabled) {
          const card = doc.querySelector("net-error-card").wrappedJSObject;
          await card.getUpdateComplete();
          card.advancedButton.click();
          await card.getUpdateComplete();
          Assert.ok(
            ContentTaskUtils.isVisible(card.advancedContainer),
            "Advanced details are open"
          );
          Assert.ok(!card.exceptionButton, "No exception is offered");
          if (strict) {
            Assert.ok(
              ContentTaskUtils.isVisible(card.badStsCertExplanation),
              "Strict transport restrictions are explained"
            );
          }
        } else {
          doc.getElementById("advancedButton").click();
          Assert.ok(
            ContentTaskUtils.isVisible(
              doc.getElementById("badCertAdvancedPanel")
            ),
            "Advanced details are open"
          );
          Assert.ok(
            doc.getElementById("exceptionDialogButton").hidden,
            "No exception is offered"
          );
          if (strict) {
            await ContentTaskUtils.waitForCondition(
              () =>
                doc
                  .getElementById("errorCode")
                  ?.textContent.includes("SSL_ERROR_BAD_CERT_DOMAIN"),
              "The strict transport error identifies the certificate mismatch"
            );
          }
        }
      }
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_blockedExceptions() {
  for (const useCard of [false, true]) {
    for (const hide of [false, true]) {
      await SpecialPowers.pushPrefEnv({
        set: [
          ["security.certerrors.felt-privacy-v1", useCard],
          ["security.certerror.hideAddException", hide],
        ],
      });
      try {
        if (!hide) {
          await checkBlockedException(BAD_STS_CERT, useCard, false);
          await checkBlockedException(BAD_STS_CERT, useCard, true);
        } else {
          await checkBlockedException(BAD_CERT, useCard, false);
        }
        await checkBlockedException(BAD_CERT, useCard, true);
      } finally {
        await SpecialPowers.popPrefEnv();
      }
    }
  }
});
