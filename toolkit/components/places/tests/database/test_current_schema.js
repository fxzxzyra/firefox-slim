/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_existing_data_is_preserved() {
  const path = await setupPlacesDatabase("places.sqlite");
  const marker = "test/current-schema";
  const bookmarks = await withFixtureConnection(path, async db => {
    await db.execute("INSERT INTO moz_meta(key, value) VALUES(:key, :value)", {
      key: marker,
      value: "retained",
    });
    return readBookmarks(db);
  });
  Assert.ok(
    bookmarks.some(row => row.type === PlacesUtils.bookmarks.TYPE_BOOKMARK)
  );

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_OK
  );
  const db = await PlacesUtils.promiseDBConnection();
  Assert.equal(await db.getSchemaVersion(), CURRENT_SCHEMA_VERSION);
  Assert.deepEqual(await readBookmarks(db), bookmarks);
  const rows = await db.execute("SELECT value FROM moz_meta WHERE key = :key", {
    key: marker,
  });
  Assert.equal(rows[0].getResultByName("value"), "retained");
  Assert.ok(!(await IOUtils.exists(path + ".corrupt")));
});
