/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function blockedTopNavigation() {
  // All these different variants to navigate the top-level should be
  // blocked.
  const variants = [
    "top", // top.location =
    "open", // self.open() with target="_top"
    "form", // <form> with target="_top"
    "link", // <a> with target="_top"
    "mailto", // top.location = mailto:
  ];
  for (const variant of variants) {
    info(`Triggering framebusting (${variant})...`);
    await BrowserTestUtils.withNewTab(
      FRAMEBUSTING_PARENT_URL,
      async browser => {
        await triggerFramebusting(browser, {}, { variant });
        await TestUtils.waitForCondition(() =>
          gBrowser
            .getNotificationBox()
            .getNotificationWithValue("popup-blocked")
        );
        is(browser.currentURI.spec, FRAMEBUSTING_PARENT_URL);
      }
    );
  }
});
