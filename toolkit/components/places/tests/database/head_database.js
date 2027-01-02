/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

{
  /* import-globals-from ../head_common.js */
  let commonFile = do_get_file("../head_common.js", false);
  let uri = Services.io.newFileURI(commonFile);
  Services.scriptloader.loadSubScriptWithOptions(uri.spec, {
    target: this,
    allowUnsafeURL: true,
  });
}

const CURRENT_SCHEMA_VERSION = Ci.nsINavHistoryService.DATABASE_SCHEMA_VERSION;
const FIRST_DOWNSTREAM_SCHEMA_VERSION = 88;

async function withFixtureConnection(path, task) {
  const db = await Sqlite.openConnection({ path });
  try {
    return await task(db);
  } finally {
    await db.close();
  }
}

async function readBookmarks(db) {
  const columns = [
    "guid",
    "type",
    "title",
    "parent",
    "position",
    "dateAdded",
    "lastModified",
  ];
  const rows = await db.execute(
    `SELECT ${columns.join(", ")} FROM moz_bookmarks ORDER BY id`
  );
  return rows.map(row =>
    Object.fromEntries(
      columns.map(column => [column, row.getResultByName(column)])
    )
  );
}

async function assertUnsupportedSchemaPreserved(schemaVersion) {
  const marker = "test/unsupported-schema";
  const value = `schema-${schemaVersion}`;
  const path = await setupPlacesDatabase("places.sqlite");
  const bookmarks = await withFixtureConnection(path, async db => {
    await db.setSchemaVersion(schemaVersion);
    await db.execute("INSERT INTO moz_meta(key, value) VALUES(:key, :value)", {
      key: marker,
      value,
    });
    return readBookmarks(db);
  });

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_LOCKED
  );
  await withFixtureConnection(path, async db => {
    Assert.equal(await db.getSchemaVersion(), schemaVersion);
    Assert.deepEqual(await readBookmarks(db), bookmarks);
    const rows = await db.execute(
      "SELECT value FROM moz_meta WHERE key = :key",
      { key: marker }
    );
    Assert.equal(rows[0].getResultByName("value"), value);
  });
  Assert.ok(!(await IOUtils.exists(path + ".corrupt")));
}
