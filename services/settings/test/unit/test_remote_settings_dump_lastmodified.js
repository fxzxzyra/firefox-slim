"use strict";

add_task(async function lastModified_of_non_existing_dump() {
  ok(!Utils._dumpStats, "_dumpStats not initialized");
  equal(
    await Utils.getLocalDumpLastModified("did not", "exist"),
    -1,
    "A non-existent dump has value -1"
  );
  ok(Utils._dumpStats, "_dumpStats was initialized");

  ok("did not/exist" in Utils._dumpStats, "cached non-existing dump result");
  delete Utils._dumpStats["did not/exist"];
});

add_task(async function lastModified_summary_is_correct() {
  ok(!!Object.keys(Utils._dumpStats).length, "Contains summary of dumps");

  for (const [identifier, lastModified] of Object.entries(Utils._dumpStats)) {
    const [bucket, collection] = identifier.split("/");
    const { timestamp } = await SharedUtils.loadJSONDump(bucket, collection);
    Assert.ok(Number.isInteger(timestamp) && timestamp >= 0, identifier);
    Assert.equal(
      await Utils.getLocalDumpLastModified(bucket, collection),
      lastModified,
      `Cached timestamp for ${identifier}`
    );
    Assert.equal(
      lastModified,
      timestamp,
      `Packaged timestamp for ${identifier}`
    );
  }
});
