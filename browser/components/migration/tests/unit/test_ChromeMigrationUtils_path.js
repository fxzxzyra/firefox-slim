"use strict";

const { ChromeMigrationUtils } = ChromeUtils.importESModule(
  "moz-src:///browser/components/migration/ChromeMigrationUtils.sys.mjs"
);

add_setup(function setup_fakePaths() {
  registerFakePath("Home", do_get_tempdir());
});

add_task(async function test_getDataPath_function() {
  const root = getRootPath();
  for (const [project, directory] of [
    ["Chrome", "google-chrome"],
    ["Chromium", "chromium"],
    ["Edge", "microsoft-edge"],
  ]) {
    const path = PathUtils.join(root, ".config", directory);
    await IOUtils.makeDirectory(path, { createAncestors: true });
    Assert.equal(await ChromeMigrationUtils.getDataPath(project), path);
  }
  Assert.equal(await ChromeMigrationUtils.getDataPath("unknown"), null);
});

add_task(async function test_selected_profile_extensions() {
  const profile = await createChromeProfile();
  Assert.deepEqual(await ChromeMigrationUtils.getExtensionList(profile.path), []);
});
