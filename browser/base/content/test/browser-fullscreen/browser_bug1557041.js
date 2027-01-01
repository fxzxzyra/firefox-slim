/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_permissionPopupExitsFullscreen() {
  await BrowserTestUtils.withNewTab("https://example.com/", async browser => {
    await DOMFullscreenTestUtils.changeFullscreen(browser, true);

    const shown = BrowserTestUtils.waitForEvent(
      window,
      "popupshown",
      true,
      event => event.target.id == "permission-popup"
    );
    const exited = DOMFullscreenTestUtils.waitForFullScreenState(
      browser,
      false
    );
    document.getElementById("identity-permission-box").click();

    const { target: panel } = await shown;
    try {
      ok(
        !document.fullscreenElement,
        "The page has left fullscreen when permissions open"
      );
      await exited;
      ok(!window.fullScreen, "The window has left fullscreen");
      is(panel.state, "open", "The permissions panel stays open");
    } finally {
      panel.hidePopup();
      await BrowserTestUtils.waitForPopupEvent(panel, "hidden");
    }
  });
});
