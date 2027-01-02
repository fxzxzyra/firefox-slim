/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

async function test_webauthn_with_cert_override({
  aTestDomain,
  aExpectSecurityError,
  aAllowCertificateOverrideByPref,
}) {
  const certOverrideService = Cc[
    "@mozilla.org/security/certoverride;1"
  ].getService(Ci.nsICertOverrideService);
  const url = "https://" + aTestDomain + "/";
  await SpecialPowers.pushPrefEnv({
    set: [
      ["network.proxy.allow_hijacking_localhost", true],
      [
        "security.webauthn.allow_with_certificate_override",
        aAllowCertificateOverrideByPref,
      ],
    ],
  });
  let authenticatorId;
  try {
    authenticatorId = add_virtual_authenticator(/*autoremove*/ false);
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      const tab = gBrowser.getTabForBrowser(browser);
      const failed = BrowserTestUtils.waitForErrorPage(browser);
      BrowserTestUtils.startLoadingURIString(browser, url);
      await failed;
      try {
        const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
        await SpecialPowers.spawn(browser, [], async () => {
          const card =
            content.document.querySelector("net-error-card").wrappedJSObject;
          await card.getUpdateComplete();
          card.advancedButton.click();
          await ContentTaskUtils.waitForCondition(
            () => card.exceptionButton && !card.exceptionButton.disabled,
            "Waiting for the certificate exception action"
          );
          card.exceptionButton.click();
        });
        await loaded;
        await SpecialPowers.spawn(browser, [url], expected => {
          Assert.equal(
            content.document.documentURI,
            expected,
            "The exception loads the requested page"
          );
        });
        const create = promiseWebAuthnMakeCredential(tab, "none", "preferred");
        if (aExpectSecurityError) {
          await Assert.rejects(
            create,
            error => error.name === "SecurityError",
            "Credential creation is blocked"
          );
          await Assert.rejects(
            promiseWebAuthnGetAssertionDiscoverable(tab),
            error => error.name === "SecurityError",
            "Credential lookup is blocked"
          );
        } else {
          await create;
          await promiseWebAuthnGetAssertionDiscoverable(tab);
        }
      } finally {
        certOverrideService.clearValidityOverride(aTestDomain, -1, {});
      }
      const blocked = BrowserTestUtils.waitForErrorPage(browser);
      BrowserCommands.reloadSkipCache();
      await blocked;
    });
  } finally {
    if (authenticatorId !== undefined) {
      remove_virtual_authenticator(authenticatorId);
    }
    await SpecialPowers.popPrefEnv();
  }
}

for (const [
  aTestDomain,
  aExpectSecurityError,
  aAllowCertificateOverrideByPref,
] of [
  ["expired.example.com", false, false],
  ["untrusted.example.com", true, false],
  ["no-subject-alt-name.example.com", true, false],
  ["badcertdomain.localhost", false, false],
  ["untrusted.example.com", false, true],
]) {
  add_task(() =>
    test_webauthn_with_cert_override({
      aTestDomain,
      aExpectSecurityError,
      aAllowCertificateOverrideByPref,
    })
  );
}
