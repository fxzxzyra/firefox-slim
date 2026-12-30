/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const FRAME_ROUTE =
  "https://example.com/browser/browser/base/content/test/browser-about/sandbox_corp_iframe.sjs";

/**
 * Waits for a single TabOpen event, then attaches waitForErrorPage
 * to the newly opened tab’s browser. Returns the tab once the error page loads.
 */
function waitForNewTabAndErrorPage() {
  let tabLoaded = BrowserTestUtils.waitForEvent(
    gBrowser.tabContainer,
    "TabOpen"
  );

  return (async () => {
    let event = await tabLoaded;
    let newTab = event.target;
    let newBrowser = newTab.linkedBrowser;

    let errorPageLoaded = BrowserTestUtils.waitForErrorPage(newBrowser);
    await errorPageLoaded;

    return newTab;
  })();
}

add_task(async function test_coopError() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    let tab;
    let frameTab;
    try {
      frameTab = await BrowserTestUtils.openNewForegroundTab(
        gBrowser,
        `${FRAME_ROUTE}?error=coop`
      );
      const popup = waitForNewTabAndErrorPage();
      await SpecialPowers.spawn(frameTab.linkedBrowser, [], () => {
        const button = content.document
          .querySelector("iframe")
          .contentDocument.querySelector("#openPopupButton");
        EventUtils.synthesizeMouseAtCenter(button, {}, content);
      });
      tab = await popup;
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [useCard],
        async cardEnabled => {
          const doc = content.document;
          Assert.equal(
            new URL(doc.documentURI).searchParams.get("e"),
            "blockedByCOOP"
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
            "https://developer.mozilla.org/docs/Web/HTTP/Headers/Cross-Origin-Opener-Policy"
          );
        }
      );
    } finally {
      if (tab) {
        BrowserTestUtils.removeTab(tab);
      }
      if (frameTab) {
        BrowserTestUtils.removeTab(frameTab);
      }
      await SpecialPowers.popPrefEnv();
    }
  }
});
