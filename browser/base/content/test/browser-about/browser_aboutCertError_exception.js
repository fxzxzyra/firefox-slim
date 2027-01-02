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

async function checkException(permanent) {
  const tab = await openErrorPage(BAD_CERT);
  try {
    const browser = tab.linkedBrowser;
    const loaded = BrowserTestUtils.browserLoaded(browser, false, BAD_CERT);
    const bytes = await SpecialPowers.spawn(browser, [], async () => {
      const doc = content.document;
      const der =
        content.docShell.failedChannel.securityInfo.serverCert.getRawDER();
      const card = doc.querySelector("net-error-card").wrappedJSObject;
      await card.getUpdateComplete();
      card.advancedButton.click();
      await card.getUpdateComplete();
      Assert.ok(
        card.exceptionButton.disabled,
        "The warning delays the exception"
      );
      card.advancedButton.click();
      await card.getUpdateComplete();
      Assert.ok(
        !card.exceptionButton,
        "Collapsing the panel removes the action"
      );
      card.advancedButton.click();
      await card.getUpdateComplete();
      const button = card.exceptionButton;
      Assert.ok(button.disabled, "Reopening starts a new warning delay");
      await ContentTaskUtils.waitForCondition(
        () => ContentTaskUtils.isVisible(button) && !button.disabled,
        "The exception is available after the warning"
      );
      button.scrollIntoView();
      EventUtils.synthesizeMouseAtCenter(button, {}, content);
      return der;
    });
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
  for (const permanent of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [[PREF_PERMANENT_OVERRIDE, permanent]],
    });
    try {
      await checkException(permanent);
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});

async function checkBlockedException(url, useFrame) {
  const tab = await openErrorPage(url, useFrame);
  try {
    const context = tab.linkedBrowser.browsingContext;
    await SpecialPowers.spawn(
      useFrame ? context.children[0] : context,
      [url == BAD_STS_CERT],
      async strict => {
        const doc = content.document;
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
          Assert.equal(
            JSON.parse(card.errorCode.dataset.l10nArgs).error,
            "SSL_ERROR_BAD_CERT_DOMAIN",
            "The strict transport error identifies the certificate mismatch"
          );
          Assert.ok(
            ContentTaskUtils.isVisible(card.badStsCertExplanation),
            "Strict transport restrictions are explained"
          );
        }
      }
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function test_blockedExceptions() {
  for (const hide of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerror.hideAddException", hide]],
    });
    try {
      if (!hide) {
        await checkBlockedException(BAD_STS_CERT, false);
        await checkBlockedException(BAD_STS_CERT, true);
      } else {
        await checkBlockedException(BAD_CERT, false);
      }
      await checkBlockedException(BAD_CERT, true);
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});
