/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_trusted_links_in_pinned_tab() {
  await BrowserTestUtils.withNewTab("https://example.com/", async browser => {
    gBrowser.pinTab(gBrowser.getTabForBrowser(browser));
    let count = gBrowser.tabs.length;
    openTrustedLinkIn("javascript:var x=0;", "current");
    is(gBrowser.tabs.length, count, "JavaScript does not open another tab");

    let sameHost = "https://example.com/?same-host";
    let loaded = BrowserTestUtils.browserLoaded(browser);
    openTrustedLinkIn(sameHost, "current");
    is(await loaded, sameHost, "Same-host navigation uses the pinned tab");

    let otherHost = "https://example.org/";
    let opened = BrowserTestUtils.waitForNewTab(gBrowser, otherHost, true);
    openTrustedLinkIn(otherHost, "current");
    await BrowserTestUtils.removeTab(await opened);
    is(
      browser.currentURI.spec,
      sameHost,
      "Cross-host navigation preserved the pinned page"
    );
  });
});
