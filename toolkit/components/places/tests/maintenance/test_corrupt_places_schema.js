/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

// A malformed schema triggers corruption recovery and preserves its backup.

add_task(async function () {
  const path = await setupPlacesDatabase(["database", "places.sqlite"]);
  let db = await Sqlite.openConnection({ path });
  await db.execute("PRAGMA writable_schema = ON");
  await db.execute(
    "UPDATE sqlite_master SET sql = 'CREATE TABLE moz_places invalid' " +
      "WHERE name = 'moz_places'"
  );
  await db.execute("PRAGMA writable_schema = OFF");
  await db.close();

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_CORRUPT
  );
  Assert.ok(await IOUtils.exists(path + ".corrupt"));
  db = await PlacesUtils.promiseDBConnection();
  await db.execute("SELECT * FROM moz_places LIMIT 1");
});
