/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { getL10nIdForThemeProp, getL10nThemeString } =
  ChromeUtils.importESModule(
    "resource://gre/modules/addons/ThemesBundledLocalization.sys.mjs"
  );

add_task(async function test_ensure_builtin_themes_are_localized() {
  let addons = await AddonManager.getAllAddons();
  let standardBuiltInThemes = addons.filter(
    addon => addon.isBuiltin && addon.type === "theme"
  );
  ok(!!standardBuiltInThemes.length, "Standard built-in themes should exist");

  const l10n = new Localization(
    ["browser/appExtensionFields.ftl", "branding/brand.ftl"],
    true
  );

  const getExpectedL10nString = (themeId, prop) => {
    const id = getL10nIdForThemeProp(themeId, prop);
    const [message] = l10n.formatMessagesSync([{ id }]);
    ok(message, `Found a localized message for fluent id ${id}`);
    return message.value;
  };

  function testLocalizedThemeWrapperProperty(theme) {
    const expectedName = getExpectedL10nString(theme.id, "name");
    const expectedDescription = getExpectedL10nString(theme.id, "description");

    Assert.equal(
      getL10nThemeString(theme.id, "name"),
      expectedName,
      `Got the expected bundled localized name for ${theme.id}`
    );
    Assert.equal(
      getL10nThemeString(theme.id, "description"),
      expectedDescription,
      `Got the expected bundled localized description for ${theme.id}`
    );

    Assert.equal(
      theme.name,
      expectedName,
      `Got the expected AddonWrapper localized name for ${theme.id}`
    );
    Assert.equal(
      theme.description,
      expectedDescription,
      `Got the expected AddonWrapper localized description for ${theme.id}`
    );
  }

  for (let standardTheme of standardBuiltInThemes) {
    testLocalizedThemeWrapperProperty(standardTheme);
  }
});
