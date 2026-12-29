/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const SEARCH_CONFIG = [
  { identifier: "engine1" },
  { identifier: "engine2" },
  { identifier: "engine3" },
];

add_setup(async function setup() {
  await SearchService.init();
});

add_task(async function test_keyword_disabled() {
  await SpecialPowers.pushPrefEnv({ set: [["keyword.enabled", false]] });
  const win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    const icon = await SearchService.defaultEngine.getIconURL();
    await TestUtils.waitForCondition(() =>
      SearchbarTestUtils.searchModeSwitcherIconIs(win, icon)
    );
    await SearchbarTestUtils.openSearchModeSwitcher(win);
  } finally {
    await BrowserTestUtils.closeWindow(win);
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_scotchbonnet_disabled() {
  await SearchTestUtils.updateRemoteSettingsConfig(SEARCH_CONFIG);
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.scotchBonnet.enableOverride", false]],
  });
  try {
    await SearchbarTestUtils.activateSearchModeSwitcherItem(
      window,
      "panel-item[data-engine-id=engine2]"
    );
    await SearchbarTestUtils.assertSearchMode(window, {
      engineName: "engine2",
      entry: "searchbutton",
      source: 3,
    });
    await SearchbarTestUtils.exitSearchMode(window, { waitForSearch: false });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
