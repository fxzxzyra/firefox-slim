/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const SECURE_CONTAINER_URL =
  "https://example.com/browser/browser/base/content/test/browser-safebrowsing/empty_file.html";

add_task(async function testNormalBrowsing() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.safebrowsing.only_top_level", false]],
  });

  await BrowserTestUtils.withNewTab(
    SECURE_CONTAINER_URL,
    async function (browser) {
      let loaded = BrowserTestUtils.browserLoaded(browser, {
        includeSubFrames: true,
        wantLoad: PHISH_URL,
        maybeErrorPage: true,
      });
      await SpecialPowers.spawn(browser, [PHISH_URL], url => {
        let iframe = content.document.createElement("iframe");
        iframe.src = url;
        content.document.body.appendChild(iframe);
      });
      checkBlockedPage(await loaded, "deceptiveBlocked");
      Assert.equal(
        browser.documentURI.spec,
        SECURE_CONTAINER_URL,
        "The parent page remains loaded"
      );
    }
  );
});
