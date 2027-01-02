/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const SUPPORT_BASE =
  "https://expired.example.com/1/firefox/fxVersion/OSVersion/language/";

add_task(async function testOfflineSupportPage() {
  await SpecialPowers.pushPrefEnv({
    set: [["app.support.baseURL", SUPPORT_BASE]],
  });
  try {
    for (const [url, page] of [
      ["https://expired.example.com/", "time-errors"],
      [
        "https://badchain.include-subdomains.pinning.example.com:443",
        "connection-not-secure",
      ],
    ]) {
      const tab = await openErrorPage(url);
      try {
        const loaded = BrowserTestUtils.waitForNewTab(
          gBrowser,
          `chrome://global/content/neterror/supportpages/${page}.html`,
          true
        );
        await SpecialPowers.spawn(
          tab.linkedBrowser,
          [SUPPORT_BASE + page],
          async expectedURL => {
            const doc = content.document;

            const card = doc.querySelector("net-error-card").wrappedJSObject;
            await card.getUpdateComplete();
            card.advancedButton.click();
            await card.getUpdateComplete();
            const link = card.learnMoreLink;
            Assert.equal(
              link.href,
              expectedURL,
              "The online help matches the certificate error"
            );
            link.scrollIntoView();
            Assert.ok(ContentTaskUtils.isVisible(link));
            EventUtils.synthesizeMouseAtCenter(link, {}, content);
          }
        );
        BrowserTestUtils.removeTab(await loaded);
      } finally {
        BrowserTestUtils.removeTab(tab);
      }
    }
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
