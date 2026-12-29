/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PROFILE = {
  id: "Default",
  name: "Person 1",
};

add_setup(async function setup_fake_paths() {
  registerFakePath("Home", do_get_tempdir());

  const target = await createChromeProfile();
  do_get_file("chrome/Default/HistoryCorrupt").copyTo(target, "History");

  target.append("Bookmarks");

  let bookmarksData = createChromeBookmarkStructure();
  await IOUtils.writeJSON(target.path, bookmarksData);
});

add_task(async function test_corrupt_history() {
  let migrator = await MigrationUtils.getMigrator("chrome");
  Assert.ok(await migrator.isSourceAvailable());

  let data = await migrator.getMigrateData(PROFILE);
  Assert.ok(
    data & MigrationUtils.resourceTypes.BOOKMARKS,
    "Bookmarks resource available."
  );
  Assert.ok(
    !(data & MigrationUtils.resourceTypes.HISTORY),
    "Corrupt history resource unavailable."
  );
});
