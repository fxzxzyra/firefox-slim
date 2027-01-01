/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests that tabs running in the parent process can hear about updates
 * to lightweight themes via contentTheme.js.
 *
 * The test loads the sidebar customization document in a tab to avoid having
 * to create a special parent-process page for the LightweightTheme
 * JSWindow actors.
 */
add_task(async function test_in_process_tab() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  const IN_PROCESS_URI =
    "chrome://browser/content/sidebar/sidebar-customize.html";
  const textColor = "rgb(0, 255, 0)";

  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser: win.gBrowser, url: IN_PROCESS_URI },
      async browser => {
        const getTextColor = () =>
          SpecialPowers.spawn(
            browser,
            [],
            () =>
              content.getComputedStyle(content.document.documentElement).color
          );
        Assert.notEqual(await getTextColor(), textColor);

        Services.obs.notifyObservers(
          {
            theme: { sidebar_text: textColor },
            darkTheme: null,
            window: win.docShell.outerWindowID,
          },
          "lightweight-theme-styling-update"
        );

        await TestUtils.waitForCondition(
          async () => (await getTextColor()) == textColor,
          "The in-process sidebar document displays the theme text color"
        );
      }
    );
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});
