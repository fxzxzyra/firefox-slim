/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

add_task(async function test_saved_management_shortcuts() {
  do_get_profile();
  const path = PathUtils.join(PathUtils.profileDir, "customKeys.json");
  const saved = {
    viewBookmarksKb: { modifiers: "accel,shift", key: "K" },
    viewOpenTabsKb: {},
    key_reload: { keycode: "VK_F5" },
  };
  await IOUtils.writeJSON(path, saved);
  const original = await IOUtils.readUTF8(path);
  const { CustomKeys } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customkeys/CustomKeys.sys.mjs"
  );

  await CustomKeys.initWindow({ closed: true });
  Assert.equal(
    await IOUtils.readUTF8(path),
    original,
    "Loading shortcuts after a window closes preserves the saved configuration"
  );

  const changedBinding = { modifiers: "accel", key: "L" };
  CustomKeys.changeKey("viewBookmarksKb", changedBinding);
  await TestUtils.waitForCondition(async () => {
    return (await IOUtils.readJSON(path)).viewBookmarksKb.key === "L";
  }, "The changed shortcut is saved");
  Assert.deepEqual(await IOUtils.readJSON(path), {
    ...saved,
    viewBookmarksKb: changedBinding,
  });

  CustomKeys.resetKey("viewBookmarksKb");
  await TestUtils.waitForCondition(async () => {
    return !Object.hasOwn(await IOUtils.readJSON(path), "viewBookmarksKb");
  }, "Resetting a shortcut removes its customization");
  Assert.deepEqual(await IOUtils.readJSON(path), {
    viewOpenTabsKb: {},
    key_reload: saved.key_reload,
  });
});
