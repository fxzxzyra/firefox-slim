/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.scotchBonnet.enableOverride", false]],
  });
});

add_task(async function test_oneOffContextMenu() {
  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: "example",
  });
  try {
    let oneOffs = UrlbarTestUtils.getOneOffSearchButtons(window);
    let engine = oneOffs
      .getSelectableButtons(false)
      .find(button => button.engine);
    for (let button of [engine, oneOffs.localButtons[0]]) {
      Assert.ok(button, "The search shortcut is available");
      let contextMenu = BrowserTestUtils.waitForEvent(button, "contextmenu");
      EventUtils.synthesizeMouseAtCenter(button, {
        type: "contextmenu",
        button: 2,
      });
      Assert.ok(
        (await contextMenu).defaultPrevented,
        "The shortcut suppresses the context menu"
      );
      Assert.ok(gURLBar.view.isOpen, "The results remain open");
    }
  } finally {
    await UrlbarTestUtils.promisePopupClose(window);
  }
});
