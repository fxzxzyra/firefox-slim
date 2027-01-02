/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function testRevokeCertificateException() {
  const url = "https://expired.example.com/";
  try {
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      await addCertificateException(browser, url);
      Assert.ok(
        BrowserTestUtils.isVisible(document.getElementById("trust-icon")),
        "The site security indicator is visible"
      );
      await withSecurityView(window, async popup => {
        Assert.ok(
          BrowserTestUtils.isVisible(
            popup.querySelector(
              "#trustpanel-security-cert-exception-overridden"
            )
          ),
          "The panel identifies the certificate exception"
        );
        const remove = popup.querySelector(
          "#trustpanel-security-remove-cert-exception"
        );
        Assert.ok(
          BrowserTestUtils.isVisible(remove),
          "The user can revoke the exception"
        );
        const errorPage = BrowserTestUtils.waitForErrorPage(browser);
        EventUtils.synthesizeMouseAtCenter(remove, {}, window);
        await errorPage;
      });
      await SpecialPowers.spawn(browser, [], () => {
        Assert.ok(
          content.document.documentURI.startsWith("about:certerror"),
          "Revoking the exception blocks the expired certificate again"
        );
      });
    });
  } finally {
    Cc["@mozilla.org/security/certoverride;1"]
      .getService(Ci.nsICertOverrideService)
      .clearValidityOverride(new URL(url).hostname, -1, {});
  }
});
