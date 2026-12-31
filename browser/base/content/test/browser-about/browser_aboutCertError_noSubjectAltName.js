/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_domainMismatch() {
  const sites = [
    ["no-subject-alt-name.example.com", null],
    ["badcertdomain.example.com", "www.badcertdomain.example.com"],
  ];
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    try {
      for (const [host, alternative] of sites) {
        const tab = await openErrorPage("https://" + host + "/");
        try {
          await SpecialPowers.spawn(
            tab.linkedBrowser,
            [useCard, host, alternative],
            checkDomainMismatch
          );
        } finally {
          BrowserTestUtils.removeTab(tab);
        }
      }
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});

async function checkDomainMismatch(useCard, host, alternative) {
  const doc = content.document;
  const card = useCard
    ? doc.querySelector("net-error-card").wrappedJSObject
    : null;
  await card?.getUpdateComplete();
  if (card) {
    card.advancedButton.click();
    await card.getUpdateComplete();
  } else {
    await ContentTaskUtils.waitForCondition(
      () => doc.getElementById("errorCode"),
      "Domain check completed"
    );
    if (doc.getElementById("badCertAdvancedPanel").hidden) {
      doc.getElementById("advancedButton").click();
    }
  }
  const code = card ? card.errorCode : doc.getElementById("errorCode");
  const details = card
    ? card.whyDangerous
    : doc.getElementById("badCertTechnicalInfo");
  const viewer = card
    ? card.viewCertificate
    : doc.getElementById("viewCertificate");
  await ContentTaskUtils.waitForCondition(
    () =>
      ContentTaskUtils.isVisible(code) &&
      code.textContent.includes("SSL_ERROR_BAD_CERT_DOMAIN"),
    "Advanced details identify a domain mismatch"
  );
  Assert.ok(
    ContentTaskUtils.isVisible(viewer),
    "The certificate can be inspected"
  );
  await ContentTaskUtils.waitForCondition(
    () =>
      details.textContent.includes(host) &&
      (!alternative || details.textContent.includes(alternative)),
    "The diagnostic identifies the requested host and any alternative"
  );
  if (card) {
    Assert.equal(
      card.learnMoreLink.getAttribute("support-page"),
      "connection-not-secure"
    );
  } else {
    Assert.equal(
      doc.getElementById("cert_domain_link")?.href ?? null,
      alternative ? "https://" + alternative + "/" : null,
      "Only a related certified host is suggested"
    );
  }
}
