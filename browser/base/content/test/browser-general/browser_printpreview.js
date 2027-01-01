"use strict";

add_task(async function testClosePrintPreviewWithEscKey() {
  const url =
    "https://example.com/browser/browser/base/content/test/browser-general/dummy_page.html";
  await BrowserTestUtils.withNewTab(url, async browser => {
    const preview = () => document.querySelector(".printPreviewBrowser");
    Assert.ok(!preview(), "Print preview starts closed");

    document.getElementById("cmd_print").doCommand();
    await TestUtils.waitForCondition(() => {
      let page = preview();
      return page && BrowserTestUtils.isVisible(page);
    }, "Print preview becomes visible");

    EventUtils.synthesizeKey("KEY_Escape");
    await TestUtils.waitForCondition(
      () => !preview(),
      "Escape closes print preview"
    );
    Assert.equal(
      gBrowser.selectedBrowser,
      browser,
      "The source tab stays selected"
    );
    Assert.equal(browser.currentURI.spec, url, "The source page stays loaded");
  });
});
