/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function testNoOtherTabsPresent() {
  let addonsWin = await loadInitialView("extension");
  let preferencesButton =
    addonsWin.document.querySelector("#preferencesButton");

  let preferencesPromise = BrowserTestUtils.waitForNewTab(
    gBrowser,
    "about:preferences"
  );

  preferencesButton.shadowRoot.querySelector("a").click();

  let preferencesTab = await preferencesPromise;

  is(gBrowser.currentURI.spec, "about:preferences", "Open a new settings tab");

  gBrowser.removeTab(preferencesTab);

  await closeView(addonsWin);
});

async function ensurePreferencesButtonFocusesTab() {
  let addonsWin = await loadInitialView("extension");
  let preferencesButton =
    addonsWin.document.querySelector("#preferencesButton");

  let tabCountBeforeClick = gBrowser.tabCount;
  EventUtils.synthesizeMouseAtCenter(preferencesButton, {}, addonsWin);
  let tabCountAfterClick = gBrowser.tabCount;

  is(
    tabCountAfterClick,
    tabCountBeforeClick,
    "preferences button should not open new tabs"
  );
  is(
    gBrowser.currentURI.spec,
    "about:preferences",
    "the correct tab should be focused"
  );

  addonsWin.focus();
  await closeView(addonsWin);
}

add_task(async function testAboutPreferencesPresent() {
  await BrowserTestUtils.withNewTab("about:preferences", async () => {
    await ensurePreferencesButtonFocusesTab();
  });
});
