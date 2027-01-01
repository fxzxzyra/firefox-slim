/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

// Tests find bar auto-close behavior

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);

add_task(async function findbar_test() {
  let url = TEST_PATH + "test_bug628179.html";
  await BrowserTestUtils.withNewTab(url, async browser => {
    let findBar = await gFindBarPromise;
    findBar.open();

    await SpecialPowers.spawn(browser, [], async function () {
      let iframe = content.document.getElementById("iframe");
      let awaitLoad = ContentTaskUtils.waitForEvent(iframe, "load", false);
      iframe.src = "https://example.org/";
      await awaitLoad;
    });

    ok(
      !findBar.hidden,
      "the Find bar isn't hidden after the location of a subdocument changes"
    );

    let findBarClosePromise = BrowserTestUtils.waitForEvent(
      gBrowser,
      "findbarclose"
    );
    findBar.close();
    await findBarClosePromise;
  });
});
