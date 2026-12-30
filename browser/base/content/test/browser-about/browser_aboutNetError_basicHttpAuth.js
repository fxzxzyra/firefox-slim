/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const AUTH_ROUTE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://mochi.test:8888/browser/browser/base/content/test/browser-about/basic_auth_route.sjs";

add_task(async function test_basicHttpAuth() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [
        ["dom.security.https_first", false],
        ["network.http.basic_http_auth.enabled", false],
        ["browser.http.blank_page_with_error_response.enabled", true],
        ["security.certerrors.felt-privacy-v1", useCard],
      ],
    });
    let tab;
    try {
      tab = await openErrorPage(AUTH_ROUTE);
      await SpecialPowers.spawn(
        tab.linkedBrowser,
        [useCard, new URL(AUTH_ROUTE).host],
        async (cardEnabled, host) => {
          const doc = content.document;
          Assert.equal(
            new URL(doc.documentURI).searchParams.get("e"),
            "basicHttpAuthDisabled"
          );
          let link;
          if (cardEnabled) {
            const card = doc.querySelector("net-error-card").wrappedJSObject;
            await card.getUpdateComplete();
            Assert.equal(
              card.hostname,
              host,
              "Hostname includes the port once"
            );
            Assert.ok(
              !card.tryAgainButton,
              "Disabled authentication cannot be retried"
            );
            card.advancedButton.click();
            await card.getUpdateComplete();
            Assert.ok(ContentTaskUtils.isVisible(card.advancedContainer));
            Assert.ok(
              !card.exceptionButton,
              "Disabled authentication cannot be bypassed"
            );
            link = card.learnMoreLink;
          } else {
            Assert.ok(doc.getElementById("netErrorButtonContainer").hidden);
            link = doc.querySelector("#errorLongDesc a");
          }
          Assert.equal(
            link.href,
            "https://developer.mozilla.org/docs/Web/Security/HTTPS-Only_Mode"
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
