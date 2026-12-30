/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const FRAME_ROUTE =
  "https://example.com/browser/browser/base/content/test/browser-about/sandbox_corp_iframe.sjs";

add_task(async function test_coepError() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    let tab;

    try {
      tab = await openErrorPage(`${FRAME_ROUTE}?error=coep`);
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [useCard],
        async cardEnabled => {
          const doc = content.document.querySelector("iframe").contentDocument;
          Assert.equal(
            new URL(doc.documentURI).searchParams.get("e"),
            "blockedByCOEP"
          );
          let link;
          if (cardEnabled) {
            const card = doc.querySelector("net-error-card").wrappedJSObject;
            await card.getUpdateComplete();
            link = card.learnMoreLink;
          } else {
            link = doc.querySelector("#errorLongDesc a");
          }
          Assert.equal(
            link.href,
            "https://developer.mozilla.org/docs/Web/HTTP/Headers/Cross-Origin-Embedder-Policy"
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
});
