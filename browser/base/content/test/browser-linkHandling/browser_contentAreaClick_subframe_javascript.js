const gExampleComRoot = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content/",
  "https://example.com/"
);
const IFRAME_FILE = "file_contentAreaClick_subframe_javascript.html";

add_task(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.link.alternative_click.block_javascript", false]],
  });

  await BrowserTestUtils.withNewTab(
    `data:text/html,<iframe src="${gExampleComRoot + IFRAME_FILE}"></iframe>`,
    async browser => {
      let newTabPromise = BrowserTestUtils.waitForNewTab(
        gBrowser,
        "about:blank"
      );
      let javascriptRanPromise = TestUtils.topicObserved(
        "contentAreaClick-javascriptRan"
      );

      let frame = browser.browsingContext.children[0];
      let expectedRemoteType = frame.currentRemoteType;
      await BrowserTestUtils.synthesizeMouseAtCenter(
        "a",
        { ctrlKey: true },
        frame
      );

      let newTab = await newTabPromise;
      let [, context] = await javascriptRanPromise;
      is(context, "top", "The script ran in a top-level document");
      is(
        newTab.linkedBrowser.remoteType,
        expectedRemoteType,
        "The new tab uses the source frame's process type"
      );
      await BrowserTestUtils.removeTab(newTab);
    }
  );
});
