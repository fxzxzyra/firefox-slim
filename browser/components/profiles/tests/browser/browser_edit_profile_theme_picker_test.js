/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
});

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

const FIRST_THEME_ID = "first-theme@example.com";
const SECOND_THEME_ID = "second-theme@example.com";
const DEFAULT_THEME_ID = "default-theme@mozilla.org";

const TEST_THEMES = {
  [FIRST_THEME_ID]: {
    name: FIRST_THEME_ID,
    version: "1.0",
    browser_specific_settings: { gecko: { id: FIRST_THEME_ID } },
    theme: {
      colors: {
        frame: "#FDE8B5",
        tab_background_text: "#000000",
      },
    },
  },
  [SECOND_THEME_ID]: {
    name: SECOND_THEME_ID,
    version: "1.0",
    browser_specific_settings: { gecko: { id: SECOND_THEME_ID } },
    theme: {
      colors: {
        frame: "#FFDBC5",
        tab_background_text: "#000000",
      },
    },
  },
};

const installTestTheme = async themeId => {
  let manifest = TEST_THEMES[themeId];
  let xpi = await AddonTestUtils.createTempWebExtensionFile({ manifest });

  let install = await lazy.AddonManager.getInstallForFile(
    xpi,
    "application/x-xpinstall"
  );
  await install.install();

  let addon = await lazy.AddonManager.getAddonByID(themeId);

  return async () => {
    await addon.uninstall();
    let defaultTheme = await lazy.AddonManager.getAddonByID(DEFAULT_THEME_ID);
    await defaultTheme.enable();
  };
};

add_setup(async function setupProfile() {
  await initGroupDatabase();
  Assert.ok(
    SelectableProfileService.currentProfile,
    "Should have a profile now"
  );
});

async function checkAvatar(browser, themeId) {
  await TestUtils.waitForCondition(
    () => SelectableProfileService.currentProfile.theme.themeId === themeId,
    "Waiting for the profile to adopt the selected theme"
  );
  const { themeBg, themeFg } = SelectableProfileService.currentProfile.theme;
  const colors = TEST_THEMES[themeId]?.theme.colors;
  const expected = colors
    ? { themeBg: colors.frame, themeFg: colors.tab_background_text }
    : SelectableProfileService.getColorsForDefaultTheme();
  Assert.deepEqual(
    InspectorUtils.colorToRGBA(themeBg),
    InspectorUtils.colorToRGBA(expected.themeBg),
    "The profile uses the selected theme's background"
  );
  Assert.deepEqual(
    InspectorUtils.colorToRGBA(themeFg),
    InspectorUtils.colorToRGBA(expected.themeFg),
    "The profile uses the selected theme's foreground"
  );
  await SpecialPowers.spawn(browser, [themeBg, themeFg], async (bg, fg) => {
    const card =
      content.document.querySelector("edit-profile-card").wrappedJSObject;
    // Compare colors using the same CSS serialization for hex and rgba values.
    const style = content.document.createElement("span").style;
    style.fill = bg;
    style.stroke = fg;
    Assert.ok(style.fill && style.stroke, "The profile supplies both colors");
    await ContentTaskUtils.waitForCondition(
      () =>
        card.headerAvatar.style.fill === style.fill &&
        card.headerAvatar.style.stroke === style.stroke,
      "The avatar uses the profile background for fill and foreground for stroke"
    );
  });
}

const clickAppearanceButton = async (browser, value, expectedAppearance) => {
  await SpecialPowers.spawn(
    browser,
    [value, expectedAppearance],
    async (val, expected) => {
      let contentEditProfileCard =
        content.document.querySelector("edit-profile-card").wrappedJSObject;
      let contentThemePicker =
        contentEditProfileCard.shadowRoot.querySelector("theme-picker");

      const EventUtils = ContentTaskUtils.getEventUtils(content);
      let button = contentThemePicker.shadowRoot.querySelector(
        `moz-segmented-control-item[value="${val}"]`
      );
      EventUtils.synthesizeMouseAtCenter(button, {}, content);

      await ContentTaskUtils.waitForCondition(
        () => contentThemePicker.appearance === expected,
        `Waiting for ${expected} mode to be set`
      );
    }
  );
};

add_task(async function test_edit_profile_theme() {
  let uninstallFirstTheme = await installTestTheme(FIRST_THEME_ID);
  let uninstallSecondTheme = await installTestTheme(SECOND_THEME_ID);

  await Services.fog.testFlushAllChildren();
  Services.fog.testResetFOG();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:editprofile",
    },
    async browser => {
      let profileUpdated = TestUtils.topicObserved("sps-profiles-updated");

      // Test selecting a theme by clicking on it
      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;

        await ContentTaskUtils.waitForCondition(
          () => editProfileCard.initialized,
          "Waiting for edit-profile-card to be initialized"
        );

        await editProfileCard.updateComplete;

        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");
        await ContentTaskUtils.waitForCondition(
          () => themePicker?.themes?.length > 0,
          "Waiting for theme picker to be populated"
        );

        Assert.ok(themePicker, "Theme picker should exist");

        let themeGroup =
          editProfileCard.shadowRoot.getElementById("theme-group");
        Assert.ok(
          themeGroup.contains(themePicker),
          "Theme picker should be inside the theme group"
        );
        const EventUtils = ContentTaskUtils.getEventUtils(content);

        let firstThemeItem = themePicker.shadowRoot.querySelector(
          "moz-visual-picker-item[value='first-theme@example.com']"
        );

        Assert.ok(
          !firstThemeItem.checked,
          "First theme chip should not be selected initially"
        );

        firstThemeItem.scrollIntoView();
        EventUtils.synthesizeMouseAtCenter(firstThemeItem, {}, content);

        await ContentTaskUtils.waitForCondition(
          () => firstThemeItem.checked,
          "Waiting for the first theme chip to be selected"
        );

        Assert.ok(
          firstThemeItem.checked,
          "First theme chip should be selected after click"
        );
      });

      // Wait for profile to be updated with the new theme
      await profileUpdated;

      let firstAddon = await lazy.AddonManager.getAddonByID(FIRST_THEME_ID);
      Assert.ok(firstAddon, "First test theme should be installed");
      Assert.ok(firstAddon.isActive, "First test theme should be active");

      await checkAvatar(browser, FIRST_THEME_ID);
      await assertThemePickerThemeChange(FIRST_THEME_ID);
      Services.fog.testResetFOG();

      profileUpdated = TestUtils.topicObserved("sps-profiles-updated");

      // Test selecting a theme via keyboard navigation
      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;
        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");
        const EventUtils = ContentTaskUtils.getEventUtils(content);

        let selectedTheme = themePicker.shadowRoot.querySelector(
          "moz-visual-picker-item[checked]"
        );
        let nextTheme = selectedTheme.nextElementSibling;

        Assert.equal(
          selectedTheme.value,
          "first-theme@example.com",
          "First theme should be selected"
        );

        // Move to the next theme and select it with Enter.
        EventUtils.synthesizeKey("KEY_ArrowRight", {}, content);
        EventUtils.synthesizeKey("KEY_Enter", {}, content);

        await ContentTaskUtils.waitForCondition(
          () => nextTheme.checked,
          "Waiting for next theme to be selected via keyboard"
        );

        Assert.ok(nextTheme.checked, "Next theme should be checked");
        Assert.equal(
          nextTheme.value,
          "second-theme@example.com",
          "Second theme should be selected after arrow key"
        );
      });

      // Wait for profile to be updated with the new theme
      await profileUpdated;

      let secondAddon = await lazy.AddonManager.getAddonByID(SECOND_THEME_ID);
      Assert.ok(secondAddon, "Second test theme should be installed");
      Assert.ok(secondAddon.isActive, "Second test theme should be active");

      await assertThemePickerThemeChange(SECOND_THEME_ID);

      const defaultTheme =
        await lazy.AddonManager.getAddonByID(DEFAULT_THEME_ID);
      await defaultTheme.enable();
      await checkAvatar(browser, DEFAULT_THEME_ID);
    }
  );

  await uninstallSecondTheme();
  await uninstallFirstTheme();
});

add_task(async function test_theme_picker_appearance_chooser() {
  const PREF_SYSTEM_USES_DARK = "ui.systemUsesDarkTheme";
  await SpecialPowers.pushPrefEnv({ clear: [[PREF_SYSTEM_USES_DARK]] });

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:editprofile",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;

        await ContentTaskUtils.waitForCondition(
          () => editProfileCard.initialized,
          "Waiting for edit-profile-card to be initialized"
        );

        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");
        await ContentTaskUtils.waitForCondition(
          () => themePicker?.themes?.length > 0,
          "Waiting for theme picker to be populated"
        );

        Assert.equal(
          themePicker.appearance,
          "device",
          "Should start in device mode"
        );
      });

      // Test dark mode
      await clickAppearanceButton(browser, "dark", "dark");

      Assert.equal(
        Services.prefs.getIntPref(PREF_SYSTEM_USES_DARK),
        1,
        "Dark mode pref should be set"
      );

      // Test light mode
      await clickAppearanceButton(browser, "light", "light");

      Assert.equal(
        Services.prefs.getIntPref(PREF_SYSTEM_USES_DARK),
        0,
        "Light mode pref should be set"
      );

      // Test device mode
      await clickAppearanceButton(browser, "device", "device");

      Assert.ok(
        !Services.prefs.prefHasUserValue(PREF_SYSTEM_USES_DARK),
        "Device mode should clear the pref"
      );
    }
  );

  await SpecialPowers.popPrefEnv();
});

add_task(async function test_theme_picker_native_theme_checkbox() {
  const PREF_NATIVE_THEME = "browser.theme.native-theme";
  await SpecialPowers.pushPrefEnv({ set: [[PREF_NATIVE_THEME, false]] });

  let defaultTheme = await lazy.AddonManager.getAddonByID(DEFAULT_THEME_ID);
  await defaultTheme.enable();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:editprofile",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;

        await ContentTaskUtils.waitForCondition(
          () => editProfileCard.initialized,
          "Waiting for edit-profile-card to be initialized"
        );

        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");
        await ContentTaskUtils.waitForCondition(
          () => themePicker?.themes?.length > 0,
          "Waiting for theme picker to be populated"
        );

        Assert.ok(!themePicker.nativeTheme, "Native theme should start off");
      });

      // Enable native theme
      await SpecialPowers.spawn(browser, [], async () => {
        let contentEditProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;
        let contentThemePicker =
          contentEditProfileCard.shadowRoot.querySelector("theme-picker");

        const EventUtils = ContentTaskUtils.getEventUtils(content);
        let checkbox =
          contentThemePicker.shadowRoot.querySelector("moz-checkbox");
        EventUtils.synthesizeMouseAtCenter(checkbox, {}, content);

        await ContentTaskUtils.waitForCondition(
          () => contentThemePicker.nativeTheme === true,
          "Waiting for native theme to be enabled"
        );
      });

      Assert.ok(
        Services.prefs.getBoolPref(PREF_NATIVE_THEME),
        "Native theme pref should be enabled"
      );

      // Disable native theme
      await SpecialPowers.spawn(browser, [], async () => {
        let contentEditProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;
        let contentThemePicker =
          contentEditProfileCard.shadowRoot.querySelector("theme-picker");

        const EventUtils = ContentTaskUtils.getEventUtils(content);
        let checkbox =
          contentThemePicker.shadowRoot.querySelector("moz-checkbox");
        EventUtils.synthesizeMouseAtCenter(checkbox, {}, content);

        await ContentTaskUtils.waitForCondition(
          () => contentThemePicker.nativeTheme === false,
          "Waiting for native theme to be disabled"
        );
      });

      Assert.ok(
        !Services.prefs.getBoolPref(PREF_NATIVE_THEME),
        "Native theme pref should be disabled"
      );
    }
  );

  await SpecialPowers.popPrefEnv();
});

add_task(async function test_external_appearance_updates_theme_preview() {
  const pref = "ui.systemUsesDarkTheme";
  await SpecialPowers.pushPrefEnv({ set: [[pref, 0]] });
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:editprofile" },
    async browser => {
      async function readPreview(appearance) {
        return SpecialPowers.spawn(
          browser,
          [appearance, DEFAULT_THEME_ID],
          async (mode, id) => {
            const card =
              content.document.querySelector(
                "edit-profile-card"
              ).wrappedJSObject;
            await ContentTaskUtils.waitForCondition(() => card.initialized);
            await card.updateComplete;
            const picker = card.shadowRoot.querySelector("theme-picker");
            await ContentTaskUtils.waitForCondition(
              () => picker.themes.length && picker.appearance === mode,
              "Waiting for the picker to reflect the external appearance change"
            );
            await picker.updateComplete;
            const preview = picker.shadowRoot.querySelector(
              `moz-visual-picker-item[value="${id}"] .theme-preview`
            );
            return content.getComputedStyle(preview).backgroundImage;
          }
        );
      }

      const light = await readPreview("light");
      await SpecialPowers.pushPrefEnv({ set: [[pref, 1]] });
      const dark = await readPreview("dark");
      Assert.notEqual(
        dark,
        light,
        "The default theme preview follows dark mode"
      );
      await SpecialPowers.popPrefEnv();
      Assert.equal(
        await readPreview("light"),
        light,
        "Restoring light mode restores the preview"
      );
    }
  );
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_theme_picker_responds_to_external_theme_change() {
  let uninstallFirstTheme = await installTestTheme(FIRST_THEME_ID);

  await Services.fog.testFlushAllChildren();
  Services.fog.testResetFOG();

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:editprofile",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;

        await ContentTaskUtils.waitForCondition(
          () => editProfileCard.initialized,
          "Waiting for edit-profile-card to be initialized"
        );

        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");
        await ContentTaskUtils.waitForCondition(
          () => themePicker?.themes?.length > 0,
          "Waiting for theme picker to be populated"
        );

        Assert.equal(
          themePicker.activeThemeId,
          "default-theme@mozilla.org",
          "Should start with default theme"
        );
      });

      let firstAddon = await lazy.AddonManager.getAddonByID(FIRST_THEME_ID);
      await firstAddon.enable();

      await SpecialPowers.spawn(browser, [], async () => {
        let editProfileCard =
          content.document.querySelector("edit-profile-card").wrappedJSObject;
        let themePicker =
          editProfileCard.shadowRoot.querySelector("theme-picker");

        await ContentTaskUtils.waitForCondition(
          () => themePicker.activeThemeId === "first-theme@example.com",
          "Waiting for theme picker to update to first theme"
        );

        Assert.equal(
          themePicker.activeThemeId,
          "first-theme@example.com",
          "Theme picker should update to first theme"
        );

        let firstThemeItem = themePicker.shadowRoot.querySelector(
          "moz-visual-picker-item[value='first-theme@example.com']"
        );
        Assert.ok(firstThemeItem.checked, "First theme should be checked");
      });

      await checkAvatar(browser, FIRST_THEME_ID);

      await Services.fog.testFlushAllChildren();
      Assert.equal(
        Glean.themePicker.change.testGetValue(),
        null,
        "External theme changes should not record theme telemetry"
      );
    }
  );

  let profileUpdated = TestUtils.topicObserved("sps-profiles-updated");
  await uninstallFirstTheme();
  await profileUpdated;
});
