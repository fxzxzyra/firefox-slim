/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { FormHistory } = ChromeUtils.importESModule(
  "resource://gre/modules/FormHistory.sys.mjs"
);

add_setup(async function setup_fakePaths() {
  registerFakePath("Home", do_get_tempdir());
});

/**
 * This function creates a testing database in the default profile,
 * populates it with 10 example data entries, migrates the database,
 * and then searches for each entry to ensure it exists in the FormHistory.
 */
async function testFormdata(migratorKey, directory) {
  const target = await createChromeProfile(directory);
  target.append("Web Data");
  await IOUtils.remove(target.path, { ignoreAbsent: true });

  // Clear any search history results
  await FormHistory.update({ op: "remove" });

  let dbConn = await Sqlite.openConnection({ path: target.path });

  await dbConn.execute(
    `CREATE TABLE "autofill" (name VARCHAR, value VARCHAR, value_lower VARCHAR, date_created INTEGER DEFAULT 0, date_last_used INTEGER DEFAULT 0, count INTEGER DEFAULT 1, PRIMARY KEY (name, value))`
  );
  for (let i = 0; i < 10; i++) {
    await dbConn.execute(
      `INSERT INTO autofill VALUES (:name, :value, :value_lower, :date_created, :date_last_used, :count)`,
      {
        name: `name${i}`,
        value: `example${i}`,
        value_lower: `example${i}`,
        date_created: Math.round(Date.now() / 1000) - i * 10000,
        date_last_used: Date.now(),
        count: i,
      }
    );
  }
  await dbConn.close();

  let migrator = await MigrationUtils.getMigrator(migratorKey);
  // Sanity check for the source.
  Assert.ok(await migrator.isSourceAvailable());

  let availableQuantity = await promiseMigration(
    migrator,
    MigrationUtils.resourceTypes.FORMDATA,
    {
      id: "Default",
      name: "Person 1",
    }
  );
  Assert.equal(availableQuantity, 10, "Available form data reported.");
  Assert.equal(
    MigrationUtils.getImportedCount("formdata"),
    10,
    "Migrated form data counted."
  );

  for (let i = 0; i < 10; i++) {
    let results = await FormHistory.search(["fieldname", "value"], {
      fieldname: `name${i}`,
      value: `example${i}`,
    });
    Assert.ok(results.length, `Should have item${i} in FormHistory`);
  }
}

add_task(async function test_Chrome() {
  await testFormdata("chrome", "google-chrome");
});

add_task(async function test_ChromiumEdge() {
  await testFormdata("chromium-edge", "microsoft-edge");
});
