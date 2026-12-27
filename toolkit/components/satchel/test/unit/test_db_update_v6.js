/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_preserve_history_and_sources() {
  const path = await copyToProfile(
    "formhistory_v3.sqlite",
    "formhistory.sqlite"
  );
  const columns = [
    "id",
    "fieldname",
    "value",
    "timesUsed",
    "firstUsed",
    "lastUsed",
    "guid",
  ];
  const query = `SELECT ${columns.join(", ")} FROM moz_formhistory ORDER BY id`;
  const snapshot = rows =>
    rows.map(row =>
      Object.fromEntries(columns.map(name => [name, row.getResultByName(name)]))
    );
  let before;
  let db = await Sqlite.openConnection({ path });
  try {
    await db.execute(`CREATE TABLE moz_sources (
      id INTEGER PRIMARY KEY,
      source TEXT NOT NULL
    )`);
    await db.execute(`CREATE TABLE moz_history_to_sources (
      history_id INTEGER,
      source_id INTEGER,
      PRIMARY KEY (history_id, source_id),
      FOREIGN KEY (history_id) REFERENCES moz_formhistory(id) ON DELETE CASCADE,
      FOREIGN KEY (source_id) REFERENCES moz_sources(id) ON DELETE CASCADE
    )`);
    await db.execute(`CREATE TABLE moz_deleted_formhistory (
      id INTEGER PRIMARY KEY,
      timeDeleted INTEGER,
      guid TEXT
    )`);
    await db.execute(
      "INSERT INTO moz_sources VALUES (1, 'https://example.com')"
    );
    await db.execute(`INSERT INTO moz_history_to_sources
      SELECT MIN(id), 1 FROM moz_formhistory`);
    await db.execute(`INSERT INTO moz_deleted_formhistory (guid, timeDeleted)
      VALUES ('retired-entry', 1000)`);
    await db.setSchemaVersion(5);
    before = snapshot(await db.execute(query));
    Assert.greater(before.length, 0);
  } finally {
    await db.close();
  }

  Assert.equal(before.length, await FormHistory.count({}));
  db = await Sqlite.openConnection({ path });
  try {
    Assert.equal(CURRENT_SCHEMA, await db.getSchemaVersion());
    Assert.ok(!(await db.tableExists("moz_deleted_formhistory")));
    Assert.deepEqual(snapshot(await db.execute(query)), before);
    const sources = await db.execute("SELECT id, source FROM moz_sources");
    Assert.equal(sources.length, 1);
    Assert.equal(sources[0].getResultByName("id"), 1);
    Assert.equal(sources[0].getResultByName("source"), "https://example.com");
    const relations = await db.execute(
      "SELECT history_id, source_id FROM moz_history_to_sources"
    );
    Assert.equal(relations.length, 1);
    Assert.equal(relations[0].getResultByName("history_id"), before[0].id);
    Assert.equal(relations[0].getResultByName("source_id"), 1);
  } finally {
    await db.close();
  }
});
