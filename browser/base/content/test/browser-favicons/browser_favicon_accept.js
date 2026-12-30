/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const ROOT = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content/",
  "http://mochi.test:8888/"
);

add_task(async function test_favicon_accept() {
  const accept = "image/vnd.microsoft.icon";
  await SpecialPowers.pushPrefEnv({ set: [["image.http.accept", accept]] });

  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:blank" },
    async browser => {
      const iconURL = ROOT + "file_generic_favicon.ico";
      const header = TestUtils.topicObserved(
        "http-on-modify-request",
        subject => subject.QueryInterface(Ci.nsIHttpChannel).URI.spec == iconURL
      ).then(([channel]) => channel.getRequestHeader("Accept"));
      const icon = waitForFaviconMessage(true, iconURL);

      BrowserTestUtils.startLoadingURIString(
        browser,
        ROOT + "file_with_favicon.html"
      );
      const [actual] = await Promise.all([header, icon]);
      Assert.equal(
        actual,
        accept,
        "Favicon requests use the image Accept header"
      );
    }
  );
});
