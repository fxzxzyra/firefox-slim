/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test_link_click_targets() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.tabs.opentabfor.middleclick", true],
      ["middlemouse.contentLoadURL", false],
    ],
  });

  const url = "https://example.org/";
  const page = `data:text/html,
    <a href="${url}">HTML</a>
    <svg width="80" height="40">
      <a href="${url}"><rect width="80" height="40"/></a>
    </svg>`;

  await BrowserTestUtils.withNewTab(page, async browser => {
    const source = browser.currentURI.spec;
    for (const [selector, event] of [
      ["body > a", { ctrlKey: true }],
      ["svg rect", { button: 1 }],
    ]) {
      const opened = BrowserTestUtils.waitForNewTab(gBrowser, url, true);
      await BrowserTestUtils.synthesizeMouseAtCenter(selector, event, browser);
      const tab = await opened;
      Assert.equal(browser.currentURI.spec, source, "Source page stays open");
      await BrowserTestUtils.removeTab(tab);
    }

    await SpecialPowers.pushPrefEnv({
      set: [
        ["browser.tabs.opentabfor.middleclick", false],
        ["middlemouse.openNewWindow", true],
      ],
    });
    const opened = BrowserTestUtils.waitForNewWindow({ url });
    await BrowserTestUtils.synthesizeMouseAtCenter(
      "body > a",
      { button: 1 },
      browser
    );
    const win = await opened;
    Assert.equal(browser.currentURI.spec, source, "Source page stays open");
    await BrowserTestUtils.closeWindow(win);
  });
});
