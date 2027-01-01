/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { UrlbarTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/UrlbarTestUtils.sys.mjs"
);
UrlbarTestUtils.init(this);

add_task(async function () {
  for (let feltPrivacyEnabled of [true, false]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", feltPrivacyEnabled]],
    });

    await BrowserTestUtils.openNewForegroundTab(gBrowser);
    await loadBadCertPage("https://expired.example.com", feltPrivacyEnabled);

    is_element_visible(
      document.getElementById("trust-icon"),
      "The site security indicator is visible"
    );
    await UrlbarTestUtils.openTrustPanel(window);
    await UrlbarTestUtils.openTrustPanelSubview(
      window,
      "trustpanel-securityInformationView"
    );
    is_element_visible(
      document.getElementById(
        "identity-popup-content-cert-exception-overridden"
      ),
      "The panel identifies the certificate exception"
    );
    const remove = document.getElementById(
      "identity-popup-remove-cert-exception"
    );
    is_element_visible(remove, "The user can revoke the exception");
    const errorPage = BrowserTestUtils.waitForErrorPage(
      gBrowser.selectedBrowser
    );
    EventUtils.synthesizeMouseAtCenter(remove, {}, window);
    await errorPage;
    await BrowserTestUtils.removeTab(gBrowser.selectedTab);

    await SpecialPowers.popPrefEnv();
  }
});
