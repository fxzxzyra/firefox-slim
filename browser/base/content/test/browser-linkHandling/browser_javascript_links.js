/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content/",
  "https://example.com/"
);
const IFRAME_PATH = TEST_PATH + "file_javascript_links_subframe.html";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.link.alternative_click.block_javascript", true],
      ["browser.tabs.opentabfor.middleclick", true],
      ["middlemouse.paste", false],
      ["middlemouse.contentLoadURL", false],
      ["general.autoScroll", false],
    ],
  });
});

async function checkBlockedClicks(target, clicks) {
  let tabs = gBrowser.tabs.length;
  let windows = BrowserWindowTracker.windowCount;
  for (let event of clicks) {
    await BrowserTestUtils.synthesizeMouseAtCenter("#script", event, target);
  }

  // Wait for a subsequent click from the same frame to reach the parent.
  let opened = BrowserTestUtils.waitForNewTab(
    gBrowser,
    "https://example.org/",
    true
  );
  await BrowserTestUtils.synthesizeMouseAtCenter(
    "#link",
    { ctrlKey: true },
    target
  );
  await BrowserTestUtils.removeTab(await opened);
  is(gBrowser.tabs.length, tabs, "Script links opened no tabs");
  is(
    BrowserWindowTracker.windowCount,
    windows,
    "Script links opened no windows"
  );
}

add_task(async function top_level_links() {
  await BrowserTestUtils.withNewTab(
    `data:text/html,<a id="script" href="javascript:alert(1)">script</a>
      <a id="link" href="https://example.org/">link</a>`,
    browser =>
      checkBlockedClicks(browser, [
        { ctrlKey: true },
        { button: 1 },
        { shiftKey: true },
      ])
  );
});

add_task(async function iframe_link() {
  await BrowserTestUtils.withNewTab(
    `data:text/html,<iframe src="${IFRAME_PATH}"></iframe>`,
    browser =>
      checkBlockedClicks(browser.browsingContext.children[0], [
        { ctrlKey: true },
      ])
  );
});
