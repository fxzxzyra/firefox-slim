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

async function assertUnsupportedSchemaPreserved(schemaVersion) {
  const marker = "test/unsupported-schema";
  const value = `schema-${schemaVersion}`;
  const path = await setupPlacesDatabase("places.sqlite");
  let db = await Sqlite.openConnection({ path });
  await db.setSchemaVersion(schemaVersion);
  await db.execute("INSERT INTO moz_meta(key, value) VALUES(:key, :value)", {
    key: marker,
    value,
  });
  const sql = "SELECT guid, title, parent, position FROM moz_bookmarks ORDER BY id";
  const readRows = async connection => (await connection.execute(sql)).map(row =>
    ["guid", "title", "parent", "position"].map(column => row.getResultByName(column))
  );
  const bookmarks = await readRows(db);
  await db.close();

  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_LOCKED
  );
  db = await Sqlite.openConnection({ path });
  try {
    Assert.equal(await db.getSchemaVersion(), schemaVersion);
    Assert.deepEqual(await readRows(db), bookmarks);
    const rows = await db.execute(
      "SELECT value FROM moz_meta WHERE key = :key",
      { key: marker }
    );
    Assert.equal(rows[0].getResultByName("value"), value);
  } finally {
    await db.close();
  }
  Assert.ok(!(await IOUtils.exists(path + ".corrupt")));
}
