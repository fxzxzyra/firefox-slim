/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_domainMismatch() {
  const sites = [
    ["no-subject-alt-name.example.com", null],
    ["badcertdomain.example.com", "www.badcertdomain.example.com"],
  ];
  for (const [host, alternative] of sites) {
    const tab = await openErrorPage("https://" + host + "/");
    try {
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [host, alternative],
        checkDomainMismatch
      );
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
});

async function checkDomainMismatch(host, alternative) {
  const card = content.document.querySelector("net-error-card").wrappedJSObject;
  await card.getUpdateComplete();
  card.advancedButton.click();
  await card.getUpdateComplete();
  Assert.equal(
    JSON.parse(card.errorCode.dataset.l10nArgs).error,
    "SSL_ERROR_BAD_CERT_DOMAIN",
    "Advanced details identify a domain mismatch"
  );
  Assert.ok(
    ContentTaskUtils.isVisible(card.viewCertificate),
    "The certificate can be inspected"
  );
  const details = card.whyDangerous;
  await ContentTaskUtils.waitForCondition(
    () => details.textContent.includes(host),
    "The diagnostic identifies the requested host"
  );
  Assert.equal(
    details.querySelector("a")?.href ?? null,
    alternative ? "https://" + alternative + "/" : null,
    "Only a related certified host is suggested"
  );
  Assert.equal(
    card.learnMoreLink.getAttribute("support-page"),
    "connection-not-secure"
  );
}
