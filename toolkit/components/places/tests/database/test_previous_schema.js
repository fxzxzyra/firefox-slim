/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function fetchVisits(db) {
  const rows = await db.execute(
    "SELECT id, place_id, userContextId FROM moz_historyvisits ORDER BY id"
  );
  return rows.map(row => [
    row.getResultByName("id"),
    row.getResultByName("place_id"),
    row.getResultByName("userContextId"),
  ]);
}

async function fetchUserContextIds(db, url) {
  let rows = await db.execute(
    `SELECT v.userContextId FROM moz_historyvisits v
     JOIN moz_places h ON h.id = v.place_id
     WHERE h.url_hash = hash(:url) AND h.url = :url
     ORDER BY v.visit_date`,
    { url }
  );
  return rows.map(r => r.getResultByName("userContextId"));
}

async function fetchBookmarks(db) {
  let rows = await db.execute(
    "SELECT id, type, fk, parent, position, title, dateAdded, lastModified, guid " +
      "FROM moz_bookmarks WHERE guid NOT IN " +
      "(:root, :menu, :toolbar, :tags, :unfiled, :mobile) ORDER BY id",
    {
      root: PlacesUtils.bookmarks.rootGuid,
      menu: PlacesUtils.bookmarks.menuGuid,
      toolbar: PlacesUtils.bookmarks.toolbarGuid,
      tags: PlacesUtils.bookmarks.tagsGuid,
      unfiled: PlacesUtils.bookmarks.unfiledGuid,
      mobile: PlacesUtils.bookmarks.mobileGuid,
    }
  );
  return rows.map(row =>
    [
      "id",
      "type",
      "fk",
      "parent",
      "position",
      "title",
      "dateAdded",
      "lastModified",
      "guid",
    ].map(name => row.getResultByName(name))
  );
}

let gVisits;
let gBookmarks;

add_task(async function setup() {
  const path = await setupPlacesDatabase("places_previous.sqlite");

  await withFixtureConnection(path, async db => {
    Assert.equal(
      await db.getSchemaVersion(),
      FIRST_DOWNSTREAM_SCHEMA_VERSION,
      "The fixture should be at the first downstream schema"
    );

    await db.execute(`UPDATE moz_historyvisits SET userContextId = 2
                    WHERE id = (SELECT MIN(id) FROM moz_historyvisits)`);
    gVisits = await fetchVisits(db);
    Assert.deepEqual(
      [...new Set(gVisits.map(([, , id]) => id))].sort(),
      [0, 2],
      "Migrate both default and container visits"
    );

    // Only page annotations still need their attribute after migration.
    await db.execute(`INSERT INTO moz_anno_attributes(name)
                    VALUES ('test/page'), ('test/item')`);
    await db.execute(`INSERT INTO moz_annos(place_id, anno_attribute_id, content)
                    SELECT (SELECT MIN(place_id) FROM moz_historyvisits), id, 'preserved'
                    FROM moz_anno_attributes WHERE name = 'test/page'`);
    await db.execute(`INSERT INTO moz_items_annos(item_id, anno_attribute_id)
                    SELECT (SELECT MIN(id) FROM moz_bookmarks WHERE type = 1), id
                    FROM moz_anno_attributes WHERE name = 'test/item'`);

    gBookmarks = await fetchBookmarks(db);
    await db.execute(
      "INSERT INTO moz_meta(key, value) VALUES " +
        "('sync/bookmarks/syncId', 'obsolete'), ('test/local', 'preserved')"
    );
  });
});

add_task(async function database_is_valid() {
  // Accessing the database for the first time triggers migration.
  Assert.equal(
    PlacesUtils.history.databaseStatus,
    PlacesUtils.history.DATABASE_STATUS_UPGRADED
  );

  const db = await PlacesUtils.promiseDBConnection();
  Assert.equal(await db.getSchemaVersion(), CURRENT_SCHEMA_VERSION);
});

add_task(async function container_history_is_preserved() {
  const db = await PlacesUtils.promiseDBConnection();

  Assert.deepEqual(
    await fetchVisits(db),
    gVisits,
    "Each visit should retain its page and container"
  );

  let columns = await db.execute(
    `SELECT "notnull", dflt_value FROM pragma_table_info('moz_historyvisits')
     WHERE name = 'userContextId'`
  );
  Assert.equal(
    columns[0].getResultByName("notnull"),
    1,
    "userContextId should be NOT NULL"
  );
  Assert.equal(
    columns[0].getResultByName("dflt_value"),
    "0",
    "userContextId should default to 0"
  );
});

add_task(async function page_annotations_are_preserved() {
  const db = await PlacesUtils.promiseDBConnection();
  const rows = await db.execute(`
    SELECT a.name, p.content FROM moz_anno_attributes a
    LEFT JOIN moz_annos p ON p.anno_attribute_id = a.id
    WHERE a.name IN ('test/page', 'test/item')
  `);
  Assert.equal(rows.length, 1, "Remove only the obsolete item attribute");
  Assert.equal(rows[0].getResultByName("name"), "test/page");
  Assert.equal(rows[0].getResultByName("content"), "preserved");
});

add_task(async function userContextId_is_stored() {
  const url = "https://example.com/container-page";
  await PlacesUtils.history.insert({
    url,
    visits: [
      { date: new Date(Date.now() - 2000) },
      { date: new Date(Date.now() - 1000), userContextId: 0 },
      { date: new Date(), userContextId: 2 },
    ],
  });

  const db = await PlacesUtils.promiseDBConnection();
  Assert.deepEqual(
    await fetchUserContextIds(db, url),
    [0, 0, 2],
    "The default container should be stored as 0"
  );
});

add_task(async function local_bookmarks_survive_sync_metadata_removal() {
  const db = await PlacesUtils.promiseDBConnection();
  Assert.deepEqual(await fetchBookmarks(db), gBookmarks);
  Assert.equal(
    (
      await db.execute(
        "SELECT name FROM pragma_table_info('moz_bookmarks') " +
          "WHERE name IN ('syncStatus', 'syncChangeCounter')"
      )
    ).length,
    0
  );
  for (let table of [
    "moz_bookmarks_deleted",
    "moz_places_extra",
    "moz_historyvisits_extra",
    "moz_items_annos",
  ]) {
    Assert.ok(!(await db.tableExists(table)), `${table} should be removed`);
  }
  Assert.equal(
    (
      await db.execute("SELECT key FROM moz_meta WHERE key LIKE :pattern", {
        pattern: "sync/%",
      })
    ).length,
    0
  );
  Assert.equal(
    (
      await db.execute("SELECT value FROM moz_meta WHERE key = 'test/local'")
    )[0].getResultByName("value"),
    "preserved"
  );
});
