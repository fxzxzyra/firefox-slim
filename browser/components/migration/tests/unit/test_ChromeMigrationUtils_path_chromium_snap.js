/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ChromeMigrationUtils } = ChromeUtils.importESModule(
  "moz-src:///browser/components/migration/ChromeMigrationUtils.sys.mjs"
);

add_setup(function setup_fakePaths() {
  registerFakePath("Home", do_get_tempdir());
});

add_task(async function test_getDataPath_function() {
  const root = getRootPath();
  await IOUtils.remove(PathUtils.join(root, ".config", "chromium"), {
    ignoreAbsent: true,
    recursive: true,
  });

  const snapPath = PathUtils.join(root, "snap", "chromium", "common", "chromium");
  await IOUtils.makeDirectory(snapPath, { createAncestors: true });

  let chromiumUserDataPath = await ChromeMigrationUtils.getDataPath("Chromium");
  Assert.equal(
    chromiumUserDataPath,
    snapPath,
    "Should get the path of Snap Chromium data directory."
  );
});
