"use strict";

add_task(async function test_close_multiple_tabs() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.privatebrowsing.autostart", false],
      ["browser.tabs.warnOnClose", true],
    ],
  });

  for (let isPrivate of [false, true]) {
    let win = await BrowserTestUtils.openNewBrowserWindow({
      private: isPrivate,
    });
    await BrowserTestUtils.openNewForegroundTab(
      win.gBrowser,
      "https://example.com/"
    );

    let prompts = 0;
    function onPrompt(dialog) {
      if (dialog.opener === win) {
        prompts++;
        executeSoon(() =>
          dialog.document.querySelector("dialog").acceptDialog()
        );
      }
    }

    Services.obs.addObserver(onPrompt, "common-dialog-loaded");
    try {
      let closed = BrowserTestUtils.windowClosed(win);
      win.BrowserCommands.tryToCloseWindow();
      await closed;
      Assert.equal(
        prompts,
        isPrivate ? 0 : 1,
        "Only ordinary windows warn about closing multiple tabs"
      );
    } finally {
      Services.obs.removeObserver(onPrompt, "common-dialog-loaded");
    }
  }
});
