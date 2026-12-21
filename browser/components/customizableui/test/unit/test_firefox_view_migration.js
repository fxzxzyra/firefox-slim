/* Any copyright is dedicated to the Public Domain.
https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// eslint-disable-next-line mozilla/no-redeclare-with-import-autofix
const { CustomizableUI } = ChromeUtils.importESModule(
  "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
);

const { updateForNewVersion } = CustomizableUI.getTestOnlyInternalProp(
  "CustomizableUIInternal"
);
const savedState = CustomizableUI.getTestOnlyInternalProp("gSavedState");

registerCleanupFunction(() => {
  Services.prefs.clearUserPref("sidebar.verticalTabs");
  CustomizableUI.setTestOnlyInternalProp("gSavedState", savedState);
});

for (const [area, verticalTabsEnabled] of [
  [CustomizableUI.AREA_TABSTRIP, false],
  [CustomizableUI.AREA_NAVBAR, true],
]) {
  add_task(async function test_preserve_firefox_view_placement() {
    Services.prefs.setBoolPref("sidebar.verticalTabs", verticalTabsEnabled);
    const remainingWidgets = verticalTabsEnabled
      ? ["alltabs-button"]
      : ["tabbrowser-tabs", "alltabs-button"];
    for (const placements of [
      ["firefox-view-button", ...remainingWidgets],
      ["home-button", "firefox-view-button", ...remainingWidgets],
      ["home-button", ...remainingWidgets],
    ]) {
      CustomizableUI.setTestOnlyInternalProp("gSavedState", {
        currentVersion: 24,
        placements: { [area]: [...placements] },
      });
      updateForNewVersion();
      const migrated =
        CustomizableUI.getTestOnlyInternalProp("gSavedState").placements[area];
      Assert.equal(
        migrated.includes("firefox-view-button"),
        placements.includes("firefox-view-button"),
        "Migration preserves whether the management entry is present"
      );
      Assert.deepEqual(
        migrated.filter(id => placements.includes(id)),
        placements,
        "Migration preserves the order of existing widgets"
      );
    }
  });
}
