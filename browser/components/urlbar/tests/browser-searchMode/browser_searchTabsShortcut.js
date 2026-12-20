/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TARGET_URL = "https://example.com/?tabs-shortcut";

add_setup(async function () {
  const target = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    TARGET_URL
  );
  const current = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "about:mozilla"
  );
  registerCleanupFunction(() => {
    BrowserTestUtils.removeTab(current);
    BrowserTestUtils.removeTab(target);
  });
});

add_task(async function keyboard_shortcut() {
  await checkTabSearch(
    () => EventUtils.synthesizeKey("a", { accelKey: true, shiftKey: true }),
    "shortcut"
  );
});

add_task(async function menu_command() {
  await checkTabSearch(
    () => document.getElementById("menu_searchTabs").doCommand(),
    "historymenu"
  );
});

async function checkTabSearch(trigger, entry) {
  await UrlbarTestUtils.promisePopupOpen(window, trigger);
  await UrlbarTestUtils.promiseSearchComplete(window);
  await UrlbarTestUtils.assertSearchMode(window, {
    source: UrlbarShared.RESULT_SOURCE.TABS,
    entry,
  });

  let found = false;
  for (let i = 0; i < UrlbarTestUtils.getResultCount(window); i++) {
    const row = await UrlbarTestUtils.waitForAutocompleteResultAt(window, i);
    if (
      row.result.type == UrlbarShared.RESULT_TYPE.TAB_SWITCH &&
      row.result.payload.url == TARGET_URL
    ) {
      found = true;
      break;
    }
  }
  Assert.ok(found, "The open tab is available as a switch-to-tab result");

  await UrlbarTestUtils.exitSearchMode(window);
  await UrlbarTestUtils.promisePopupClose(window, () => gURLBar.blur());
}
