/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function unblockFromPermissionsPanel() {
  await BrowserTestUtils.withNewTab(FRAMEBUSTING_PARENT_URL, async browser => {
    await triggerFramebusting(browser);
    const button = document.getElementById("identity-permission-box");
    await TestUtils.waitForCondition(() => button.checkVisibility());
    const shown = BrowserTestUtils.waitForEvent(
      window,
      "popupshown",
      true,
      event => event.target.id == "permission-popup"
    );
    button.click();
    const { target: panel } = await shown;
    try {
      const link = await TestUtils.waitForCondition(() =>
        panel.querySelector("#blocked-popup-indicator-item label")
      );
      Assert.ok(link.checkVisibility(), "The blocked redirect can be opened");
      const redirected = waitForRedirect(browser);
      link.click();
      await redirected;
      checkNoPopupPermission();
    } finally {
      panel.hidePopup();
      await BrowserTestUtils.waitForPopupEvent(panel, "hidden");
    }
  });
});
