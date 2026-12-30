/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_places_db_stats_table() {
  await BrowserTestUtils.withNewTab("about:support", async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      const table = content.document.getElementById(
        "place-database-stats-tbody"
      );
      const toggle = content.document.getElementById(
        "place-database-stats-toggle"
      );
      await ContentTaskUtils.waitForCondition(() => table.querySelector("td"));
      ok(ContentTaskUtils.isHidden(table), "Statistics start collapsed");
      toggle.click();
      ok(ContentTaskUtils.isVisible(table), "Statistics are visible");
      toggle.click();
      ok(ContentTaskUtils.isHidden(table), "Statistics collapse again");
    });
  });
});

async function readPlacesDates(maintenance, vacuum) {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["places.database.lastMaintenance", maintenance],
      ["storage.vacuum.last.places.sqlite", vacuum],
    ],
  });
  return BrowserTestUtils.withNewTab("about:support", browser =>
    SpecialPowers.spawn(browser, [], async () => {
      const cells = [
        "place-database-last-idle-maintenance-data",
        "place-database-last-vacuum-date",
        "place-database-last-integrity-corruption-date",
      ].map(id => content.document.getElementById(id));
      await ContentTaskUtils.waitForCondition(() =>
        cells.every(cell => cell.textContent)
      );
      return cells.map(cell => cell.textContent);
    })
  );
}

add_task(async function test_places_dates() {
  const timestamp = Date.UTC(2025, 10, 21, 12, 16) / 1000;
  const [date, missing, corruption] = await readPlacesDates(timestamp, 0);
  Assert.notEqual(date, missing, "Only the maintenance date is available");
  Assert.equal(corruption, missing, "No corruption file exists");

  Assert.deepEqual(
    await readPlacesDates(0, timestamp),
    [missing, date, missing],
    "The vacuum date follows its own preference"
  );

  const path = PathUtils.join(PathUtils.profileDir, "places.sqlite.corrupt");
  await IOUtils.writeUTF8(path, "test", { mode: "create" });
  try {
    await IOUtils.setModificationTime(path, timestamp * 1000);
    Assert.deepEqual(
      await readPlacesDates(0, 0),
      [missing, missing, date],
      "The corruption date follows the file modification time"
    );
  } finally {
    await IOUtils.remove(path);
  }
});
