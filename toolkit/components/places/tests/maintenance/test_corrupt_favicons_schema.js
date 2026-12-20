/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

// A malformed favicon schema is replaced without discarding the main database.

add_task(async function () {
  const placesPath = await setupPlacesDatabase(["database", "places.sqlite"]);
  let db = await Sqlite.openConnection({ path: placesPath });
  const count = (await db.execute("SELECT count(*) AS count FROM moz_bookmarks"))[0]
    .getResultByName("count");
  await db.close();

  const path = await setupPlacesDatabase(
    ["database", "favicons.sqlite"],
    "favicons.sqlite"
  );
  db = await Sqlite.openConnection({ path });
  await db.execute("PRAGMA writable_schema = ON");
  await db.execute(
    "UPDATE sqlite_master SET sql = 'CREATE TABLE moz_icons invalid' " +
      "WHERE name = 'moz_icons'"
  );
  await db.execute("PRAGMA writable_schema = OFF");
  await db.close();

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_OK
  );
  db = await PlacesUtils.promiseDBConnection();
  Assert.equal((await db.execute("SELECT 1 FROM moz_icons")).length, 0);
  Assert.equal(
    (await db.execute("SELECT count(*) AS count FROM moz_bookmarks"))[0]
      .getResultByName("count"),
    count
  );
});
