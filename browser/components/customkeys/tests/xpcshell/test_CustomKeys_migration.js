/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

add_task(async function test_saved_management_shortcuts() {
  do_get_profile();
  const path = PathUtils.join(PathUtils.profileDir, "customKeys.json");
  const currentBinding = { modifiers: "accel,shift", key: "K" };
  const unrelatedBinding = { keycode: "VK_F5" };
  await IOUtils.writeJSON(path, {
    viewBookmarksSidebarKb: { modifiers: "accel", key: "X" },
    viewBookmarksKb: currentBinding,
    viewOpenTabsSidebarKb: {},
    key_reload: unrelatedBinding,
  });
  const { CustomKeys } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customkeys/CustomKeys.sys.mjs"
  );

  // A window may close while its configuration is loading.
  await CustomKeys.initWindow({ closed: true });
  await TestUtils.waitForCondition(async () => {
    const saved = await IOUtils.readJSON(path);
    return !Object.hasOwn(saved, "viewBookmarksSidebarKb");
  }, "The migrated configuration is saved");
  const migrated = await IOUtils.readJSON(path);
  Assert.deepEqual(migrated, {
    viewBookmarksKb: currentBinding,
    viewOpenTabsKb: {},
    key_reload: unrelatedBinding,
  });
  await CustomKeys.initWindow({ closed: true });
  Assert.deepEqual(await IOUtils.readJSON(path), migrated);
});
