requestLongerTimeout(2);

const TEST_URL =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.com/browser/browser/base/content/test/browser-general/app_bug575561.html";

add_task(async function test_pinned_links() {
  await testLink("#same", "example.com");
  await testLink("#www", "www.example.com");
  await testLink("#subdomain", "test1.example.com", { newTab: true });
  await testLink("#other", "example.org", { newTab: true });
  await testLink("#other", "example.org", { pinned: false });
  await testLink("#named", "example.org", { newTab: true });
  await testLink("a", "example.org", { subframe: true });
});

async function testLink(
  selector,
  host,
  { pinned = true, newTab = false, subframe = false } = {}
) {
  // eslint-disable-next-line sdl/no-insecure-url
  let expected = `http://${host}/browser/browser/base/content/test/browser-general/dummy_page.html`;
  await BrowserTestUtils.withNewTab(TEST_URL, async browser => {
    if (pinned) {
      gBrowser.pinTab(gBrowser.getTabForBrowser(browser));
    }
    let loaded = newTab
      ? BrowserTestUtils.waitForNewTab(gBrowser, expected, true)
      : BrowserTestUtils.browserLoaded(browser, { includeSubFrames: subframe });
    let target = subframe ? browser.browsingContext.children[0] : browser;
    await SpecialPowers.spawn(target, [selector], link => {
      content.document.querySelector(link).click();
    });

    if (newTab) {
      await BrowserTestUtils.removeTab(await loaded);
    } else {
      is(await loaded, expected, "The link loaded in the requested frame");
    }
    if (newTab || subframe) {
      is(browser.currentURI.spec, TEST_URL, "The pinned page stayed open");
    }
  });
}

add_task(async function test_hostless_link() {
  await BrowserTestUtils.withNewTab("about:robots", async browser => {
    gBrowser.pinTab(gBrowser.getTabForBrowser(browser));
    let loaded = BrowserTestUtils.browserLoaded(browser, {
      wantLoad: "about:blank",
    });
    await SpecialPowers.spawn(browser, [], () => {
      let link = content.document.createElement("a");
      link.href = "about:blank";
      content.document.body.appendChild(link);
      link.click();
    });
    is(await loaded, "about:blank", "A hostless link stays in the pinned tab");
  });
});
