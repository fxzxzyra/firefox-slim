/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_clockSkew() {
  // The test certificate is valid only on January 5-6, 2010.
  const now = Math.floor(Date.now() / 1000);
  const skew = now - Date.UTC(2010, 0, 5, 12) / 1000;
  const day = 86400;
  const recent = now - 60;
  const cases = [
    { difference: skew, fetched: recent, retry: true },
    { difference: skew, fetched: now - 7 * day, retry: false },
    { difference: skew + 2 * day, fetched: recent, retry: false },
    { difference: day, fetched: recent, retry: false },
    { difference: 3600, fetched: recent, retry: false },
    { difference: 0, fetched: 0, retry: false },
    { difference: 0, fetched: recent, retry: false },
  ];

  for (const useCard of [false, true]) {
    for (const { difference, fetched, retry } of cases) {
      info(
        `Card: ${useCard}, clock difference: ${difference}, last fetch: ${fetched}`
      );
      await SpecialPowers.pushPrefEnv({
        set: [
          ["security.certerrors.felt-privacy-v1", useCard],
          ["services.settings.clock_skew_seconds", difference],
          ["services.settings.last_update_seconds", fetched],
        ],
      });
      let tab;
      try {
        tab = await openErrorPage("https://expired.example.com/");
        await SpecialPowers.spawn(
          tab.linkedBrowser,
          [useCard, retry],
          async (cardLayout, expectRetry) => {
            const doc = content.document;
            const card = cardLayout
              ? doc.querySelector("net-error-card").wrappedJSObject
              : null;
            await card?.getUpdateComplete();
            const root = card ? card.shadowRoot : doc;
            const back = card
              ? card.returnButton
              : doc.getElementById("returnButton");
            const again = card
              ? card.tryAgainButton
              : doc.getElementById("certErrorTryAgainButton");
            const advanced = card
              ? card.advancedButton
              : doc.getElementById("advancedButton");
            const visible = el => !!el && ContentTaskUtils.isVisible(el);
            Assert.equal(
              visible(again),
              expectRetry,
              "Retry when the corrected time would validate the certificate"
            );
            Assert.equal(
              visible(back),
              !expectRetry,
              "Offer a safe return for an expired certificate"
            );
            Assert.equal(
              visible(advanced),
              !expectRetry,
              "Only ordinary expiration offers advanced actions"
            );
            await ContentTaskUtils.waitForCondition(
              () => root.activeElement === (expectRetry ? again : back),
              "The visible recovery action takes focus"
            );
            if (card && !expectRetry) {
              advanced.click();
              await card.getUpdateComplete();
            }
            const help = card
              ? card.learnMoreLink
              : doc.getElementById("learnMoreLink");
            await ContentTaskUtils.waitForCondition(
              () => visible(help) && help.href.endsWith("/time-errors"),
              "Time error help is available"
            );
          }
        );
      } finally {
        if (tab) {
          BrowserTestUtils.removeTab(tab);
        }
        await SpecialPowers.popPrefEnv();
      }
    }
  }
});
