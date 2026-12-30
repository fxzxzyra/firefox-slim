/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function testBlockedFrame() {
  const root = getRootDirectory(gTestPath);
  const parentURL =
    root.replace("chrome://mochitests/content", "https://example.com") +
    "dummy_page.html";
  const frameRoot = root.replace(
    "chrome://mochitests/content",
    "https://example.org"
  );
  const helpURL =
    Services.urlFormatter.formatURLPref("app.support.baseURL") +
    "xframe-neterror-page";

  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    try {
      for (const [file, error] of [
        ["csp_iframe.sjs", "cspBlocked"],
        ["xfo_iframe.sjs", "xfoBlocked"],
      ]) {
        await BrowserTestUtils.withNewTab(parentURL, async browser => {
          const tab = gBrowser.getTabForBrowser(browser);
          await injectErrorPageFrame(tab, frameRoot + file, true);
          const frame = browser.browsingContext.children[0];
          await SpecialPowers.spawn(
            frame,
            [useCard, error, helpURL],
            async (cardEnabled, code, expectedURL) => {
              const doc = content.document;
              Assert.equal(
                new URL(doc.documentURI).searchParams.get("e"),
                code
              );
              let link;
              if (cardEnabled) {
                const card =
                  doc.querySelector("net-error-card").wrappedJSObject;
                await card.getUpdateComplete();
                Assert.ok(
                  !card.tryAgainButton,
                  "A blocked frame cannot be retried"
                );
                link = card.learnMoreLink;
              } else {
                Assert.ok(doc.getElementById("netErrorButtonContainer").hidden);
                link = doc.getElementById("learnMoreLink");
              }
              Assert.equal(
                link.href,
                expectedURL,
                "The help link explains blocked frames"
              );
              Assert.ok(ContentTaskUtils.isVisible(link));
            }
          );
        });
      }
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});
