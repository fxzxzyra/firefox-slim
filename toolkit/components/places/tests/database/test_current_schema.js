/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function readBookmarks(db) {
  const columns = ["guid", "title", "parent", "position", "dateAdded", "lastModified"];
  const rows = await db.execute(
    `SELECT ${columns.join(", ")} FROM moz_bookmarks WHERE type = 1 ORDER BY guid`
  );
  return rows.map(row => columns.map(column => row.getResultByName(column)));
}

add_task(async function test_existing_data_is_preserved() {
  const path = await setupPlacesDatabase("places.sqlite");
  const marker = "test/current-schema";
  let db = await Sqlite.openConnection({ path });
  const bookmarks = await readBookmarks(db);
  Assert.greater(bookmarks.length, 0);
  await db.execute("INSERT INTO moz_meta(key, value) VALUES(:key, :value)", {
    key: marker,
    value: "retained",
  });
  await db.close();

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_OK
  );
  db = await PlacesUtils.promiseDBConnection();
  Assert.equal(await db.getSchemaVersion(), CURRENT_SCHEMA_VERSION);
  Assert.deepEqual(await readBookmarks(db), bookmarks);
  const rows = await db.execute("SELECT value FROM moz_meta WHERE key = :key", {
    key: marker,
  });
  Assert.equal(rows[0].getResultByName("value"), "retained");
  Assert.ok(!(await IOUtils.exists(path + ".corrupt")));
});
