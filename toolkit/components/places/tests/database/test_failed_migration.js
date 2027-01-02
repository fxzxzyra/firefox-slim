/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_failed_migration_preserves_original_data() {
  const path = await setupPlacesDatabase("places_previous.sqlite");
  const bookmarks = await withFixtureConnection(path, async db => {
    await db.execute(
      "INSERT INTO moz_meta(key, value) VALUES('sync/test', 'retained-on-failure')"
    );
    await db.execute(`
      CREATE TRIGGER reject_meta_migration BEFORE DELETE ON moz_meta
      WHEN old.key = 'sync/test'
      BEGIN
        SELECT RAISE(ABORT, 'migration test failure');
      END
    `);
    return readBookmarks(db);
  });

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_LOCKED
  );
  await withFixtureConnection(path, async db => {
    Assert.equal(await db.getSchemaVersion(), FIRST_DOWNSTREAM_SCHEMA_VERSION);
    Assert.deepEqual(await readBookmarks(db), bookmarks);
    const columns = await db.execute(
      "SELECT name FROM pragma_table_info('moz_bookmarks') " +
        "WHERE name IN ('syncStatus', 'syncChangeCounter')"
    );
    Assert.equal(columns.length, 2);
    const rows = await db.execute(
      "SELECT value FROM moz_meta WHERE key = 'sync/test'"
    );
    Assert.equal(rows[0].getResultByName("value"), "retained-on-failure");
  });
  Assert.ok(!(await IOUtils.exists(path + ".corrupt")));
});
