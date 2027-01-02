/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const FRAME_ROUTE =
  "https://example.com/browser/browser/base/content/test/browser-about/sandbox_corp_iframe.sjs";

async function checkPolicyError(context, error, helpURL) {
  await SpecialPowers.spawn(
    context,
    [error, helpURL],
    async (code, expectedURL) => {
      const doc = content.document;
      Assert.equal(new URL(doc.documentURI).searchParams.get("e"), code);
      const card = await ContentTaskUtils.waitForCondition(
        () => doc.querySelector("net-error-card")?.wrappedJSObject,
        "Waiting for the blocked page"
      );
      await card.getUpdateComplete();
      Assert.ok(!card.tryAgainButton, "A policy block cannot be retried");
      Assert.equal(card.learnMoreLink.href, expectedURL);
      Assert.ok(ContentTaskUtils.isVisible(card.learnMoreLink));
    }
  );
}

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

  for (const [file, error] of [
    ["csp_iframe.sjs", "cspBlocked"],
    ["xfo_iframe.sjs", "xfoBlocked"],
  ]) {
    await BrowserTestUtils.withNewTab(parentURL, async browser => {
      const tab = gBrowser.getTabForBrowser(browser);
      await injectErrorPageFrame(tab, frameRoot + file, true);
      const frame = browser.browsingContext.children[0];
      await checkPolicyError(frame, error, helpURL);
    });
  }
});

add_task(async function test_coepError() {
  await BrowserTestUtils.withNewTab(
    FRAME_ROUTE + "?error=coep",
    async browser => {
      await checkPolicyError(
        browser.browsingContext.children[0],
        "blockedByCOEP",
        "https://developer.mozilla.org/docs/Web/HTTP/Headers/Cross-Origin-Embedder-Policy"
      );
    }
  );
});

add_task(async function test_coopError() {
  await BrowserTestUtils.withNewTab(
    FRAME_ROUTE + "?error=coop",
    async browser => {
      const popup = BrowserTestUtils.waitForEvent(
        gBrowser.tabContainer,
        "TabOpen"
      );
      const failed = popup.then(({ target }) =>
        BrowserTestUtils.waitForErrorPage(target.linkedBrowser)
      );
      await SpecialPowers.spawn(browser.browsingContext.children[0], [], () => {
        const button = content.document.getElementById("openPopupButton");
        EventUtils.synthesizeMouseAtCenter(button, {}, content);
      });
      const { target: tab } = await popup;
      try {
        await failed;
        await checkPolicyError(
          tab.linkedBrowser.browsingContext,
          "blockedByCOOP",
          "https://developer.mozilla.org/docs/Web/HTTP/Headers/Cross-Origin-Opener-Policy"
        );
      } finally {
        BrowserTestUtils.removeTab(tab);
      }
    }
  );
});
