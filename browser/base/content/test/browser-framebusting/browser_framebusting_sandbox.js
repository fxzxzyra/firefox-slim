/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function sandboxBlocksNavigation() {
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    const loaded = BrowserTestUtils.browserLoaded(
      browser,
      true,
      FRAMEBUSTING_FRAME_URL
    );
    await triggerFramebusting(browser, { sandbox: "allow-scripts" });
    await loaded;
    is(browser.currentURI.spec, FRAMEBUSTING_PARENT_URL);
    Assert.ok(
      !gBrowser.getNotificationBox().getNotificationWithValue("popup-blocked"),
      "Sandbox restrictions cannot be lifted from a popup notification"
    );
  });
});

add_task(async function sandboxAllowsTopNavigation() {
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    const redirected = waitForRedirect(browser);
    await triggerFramebusting(browser, {
      sandbox: "allow-scripts allow-top-navigation",
    });
    await redirected;
    is(browser.currentURI.spec, FRAMEBUSTING_FRAME_URL);
  });
});
