/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_INSTALL_SOURCE = "about:addons";

const { AddonManager } = ChromeUtils.importESModule(
  "resource://gre/modules/AddonManager.sys.mjs"
);
const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);
const { getThemesList } = ChromeUtils.importESModule(
  "moz-src:///browser/themes/ThemesList.sys.mjs"
);

AddonTestUtils.init(this);
AddonTestUtils.overrideCertDB();

add_setup(async function setup() {
  Services.fog.initializeFOG();
  AddonTestUtils.createAppInfo(
    "xpcshell@tests.mozilla.org",
    "XPCShell",
    "1",
    "1.9.2"
  );
  await AddonTestUtils.promiseStartupManager();
});

add_task(async function test_getThemesList_installSource_mandatory() {
  await Assert.rejects(
    getThemesList({}),
    /getThemesList installSource option is mandatory/,
    "getThemesList rejects when installSource is not passed"
  );
  await Assert.rejects(
    getThemesList({ installSource: "" }),
    /getThemesList installSource option is mandatory/,
    "getThemesList rejects when installSource is an empty string"
  );
});

add_task(async function test_installed_theme_lifecycle() {
  const themeId = "installed-theme@example.com";
  const manager = await getThemesList({ installSource: TEST_INSTALL_SOURCE });
  Assert.ok(
    !(await manager.getThemesInfo()).some(theme => theme.id === themeId)
  );
  Assert.strictEqual(await manager.updateThemeState(themeId, true), false);

  const xpi = AddonTestUtils.createTempWebExtensionFile({
    manifest: {
      name: "Installed theme",
      version: "1.0",
      theme: {},
      browser_specific_settings: { gecko: { id: themeId } },
    },
  });
  await AddonTestUtils.promiseInstallFile(xpi);
  const addon = await AddonManager.getAddonByID(themeId);
  try {
    let themes = await manager.getThemesInfo();
    Assert.equal(themes.find(theme => theme.id === themeId).name, addon.name);
    Assert.equal(new Set(themes.map(theme => theme.id)).size, themes.length);

    Assert.strictEqual(await manager.updateThemeState(themeId, false), true);
    Assert.ok(addon.userDisabled, "Installed themes can be disabled");
    Assert.ok(
      (await manager.getThemesInfo()).some(theme => theme.id === themeId),
      "A disabled theme remains available for selection"
    );

    Services.fog.testResetFOG();
    Assert.strictEqual(
      await manager.updateThemeState(themeId, true, { layout: "full" }),
      true
    );
    Assert.ok(addon.isActive, "The installed theme is enabled");
    const events = Glean.themePicker.change.testGetValue();
    Assert.equal(events.length, 1);
    Assert.equal(events[0].extra.theme_id, themeId);
    Assert.equal(events[0].extra.source, TEST_INSTALL_SOURCE);
  } finally {
    await addon.uninstall();
  }
  Assert.ok(
    !(await manager.getThemesInfo()).some(theme => theme.id === themeId)
  );
  Assert.strictEqual(
    await manager.updateThemeState(themeId, true),
    false,
    "A removed theme is not downloaded or reinstalled by selection"
  );
});

add_task(async function test_extension_is_not_a_theme() {
  const id = "ordinary-extension@example.com";
  const xpi = AddonTestUtils.createTempWebExtensionFile({
    manifest: {
      name: "Ordinary extension",
      version: "1.0",
      browser_specific_settings: { gecko: { id } },
    },
  });
  await AddonTestUtils.promiseInstallFile(xpi);
  const addon = await AddonManager.getAddonByID(id);
  try {
    const manager = await getThemesList({ installSource: TEST_INSTALL_SOURCE });
    Assert.ok(!(await manager.getThemesInfo()).some(theme => theme.id === id));
    Assert.strictEqual(await manager.updateThemeState(id, false), false);
    Assert.ok(addon.isActive, "Theme selection does not disable an extension");
  } finally {
    await addon.uninstall();
  }
});
