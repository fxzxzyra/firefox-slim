"use strict";

const { ChromeMigrationUtils } = ChromeUtils.importESModule(
  "moz-src:///browser/components/migration/ChromeMigrationUtils.sys.mjs"
);

const SUB_DIRECTORIES = {
  Chrome: [".config", "google-chrome"],
  Chromium: [".config", "chromium"],
  Canary: [],
};

add_task(async function setup_fakePaths() {
  registerFakePath("Home", do_get_tempdir());
});

add_task(async function test_getDataPath_function() {
  let projects = ["Chrome", "Chromium", "Canary"];
  let rootPath = getRootPath();

  for (let project of projects) {
    let subfolders = SUB_DIRECTORIES[project];

    await IOUtils.makeDirectory(PathUtils.join(rootPath, ...subfolders), {
      createAncestor: true,
      ignoreExisting: true,
    });
  }

  let chromeUserDataPath = await ChromeMigrationUtils.getDataPath("Chrome");
  let chromiumUserDataPath = await ChromeMigrationUtils.getDataPath("Chromium");
  let canaryUserDataPath = await ChromeMigrationUtils.getDataPath("Canary");
  Assert.equal(
    chromeUserDataPath,
    PathUtils.join(getRootPath(), ".config", "google-chrome"),
    "Should get the path of Chrome data directory."
  );
  Assert.equal(
    chromiumUserDataPath,
    PathUtils.join(getRootPath(), ".config", "chromium"),
    "Should get the path of Chromium data directory."
  );
  Assert.equal(canaryUserDataPath, null, "Should get null for Canary.");
});

add_task(async function test_getExtensionPath_function() {
  let extensionPath = await ChromeMigrationUtils.getExtensionPath("Default");
  let expectedPath = PathUtils.join(
    getRootPath(),
    ".config",
    "google-chrome",
    "Default",
    "Extensions"
  );
  Assert.equal(
    extensionPath,
    expectedPath,
    "Should get the path of extensions directory."
  );
});
