/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

add_task(async function test_sidebar_button() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.verticalTabs", false],
      ["sidebar.visibility", "hide-on-close"],
      ["sidebar.position_start", true],
    ],
  });
  await SidebarController.waitUntilStable();
  let sidebar = document.getElementById("sidebar-container");
  let wasHidden = sidebar.hidden;
  await clickNavBarEdge("start");
  await SidebarController.waitUntilStable();
  is(
    sidebar.hidden,
    !wasHidden,
    "Clicking the first pixel toggles the sidebar"
  );

  await clickNavBarEdge("start");
  await SidebarController.waitUntilStable();
  is(sidebar.hidden, wasHidden, "A second click restores the sidebar");
});

add_task(async function test_back_button() {
  await SpecialPowers.pushPrefEnv({ set: [["sidebar.position_start", false]] });
  await SidebarController.waitUntilStable();
  let firstLocation =
    // eslint-disable-next-line sdl/no-insecure-url
    "http://example.org/browser/browser/base/content/test/browser-general/dummy_page.html";
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: firstLocation },
    async browser => {
      await SpecialPowers.spawn(browser, [], async function () {
        // Mark the first entry as having been interacted with.
        content.document.notifyUserGestureActivation();
        content.history.pushState("page2", "page2", "page2");
      });
      await TestUtils.waitForCondition(
        () => !document.getElementById("back-button").disabled,
        "Wait for the back button to be enabled"
      );
      let popped = BrowserTestUtils.waitForContentEvent(
        browser,
        "popstate",
        true
      );
      await clickNavBarEdge("start");
      await popped;
      is(
        browser.currentURI.spec,
        firstLocation,
        "Clicking the first pixel navigates back"
      );
    }
  );
});
