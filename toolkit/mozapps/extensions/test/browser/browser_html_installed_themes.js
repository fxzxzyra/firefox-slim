/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

add_task(async function test_manually_installed_theme_management() {
  const id = "manually-installed-theme@example.com";
  const xpi = AddonTestUtils.createTempWebExtensionFile({
    manifest: {
      name: "Manually installed theme",
      version: "1.0",
      theme: { colors: { frame: "#123456", tab_background_text: "#ffffff" } },
      browser_specific_settings: { gecko: { id } },
    },
  });
  const addon = await AddonManager.installTemporaryAddon(xpi);
  let win;
  try {
    await addon.disable();
    win = await loadInitialView("theme");
    const card = getAddonCard(win, id);
    ok(card, "A manually installed theme has its ordinary management card");
    const changed = TestUtils.waitForPrefChange(
      "extensions.activeThemeID",
      value => value === id
    );
    card.querySelector('[action="toggle-disabled"]').click();
    await changed;
    ok(addon.isActive, "The installed theme can be enabled from about:addons");

    const disabled = TestUtils.waitForPrefChange(
      "extensions.activeThemeID",
      value => value === "default-theme@mozilla.org"
    );
    getAddonCard(win, id).querySelector('[action="toggle-disabled"]').click();
    await disabled;
    ok(addon.userDisabled, "The installed theme can be disabled");
  } finally {
    if (win) {
      await closeView(win);
    }
    await addon.uninstall();
  }
});

add_task(async function test_builtin_theme_previews() {
  const win = await loadInitialView("theme");
  try {
    for (const [id, colorScheme] of [
      ["firefox-compact-light@mozilla.org", "light"],
      ["firefox-compact-dark@mozilla.org", "dark"],
    ]) {
      const preview = getAddonCard(win, id).querySelector("theme-preview");
      await preview.updateComplete;
      const image = preview.querySelector("img");
      is(
        image.style.colorScheme,
        colorScheme,
        "Built-in theme preview mode is retained"
      );
      ok(
        image.src.endsWith("preview-nova.svg"),
        "Built-in theme preview is bundled"
      );
    }
  } finally {
    await closeView(win);
  }
});
