const collections = ["bundle-first", "bundle-second"];
const timestamp = 1700000000000;

add_setup(async () => {
  const changesets = collections.map(id => ({
    metadata: { bucket: "main", id, flags: ["startup"] },
    timestamp,
    changes: [{ id: id + "-record", last_modified: timestamp }],
  }));
  const path = await IOUtils.createUniqueFile(
    PathUtils.tempDir,
    "startup.json.mozlz4"
  );
  registerCleanupFunction(() => IOUtils.remove(path));
  await IOUtils.writeJSON(path, changesets, { compress: true });

  const server = new HttpServer();
  server.start(-1);
  const origin = `http://localhost:${server.identity.primaryPort}`;
  server.registerFile(
    "/cdn/bundles/startup.json.mozlz4",
    await IOUtils.getFile(path)
  );
  server.registerPathHandler("/v1/", (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.write(
      JSON.stringify({
        capabilities: { attachments: { base_url: origin + "/cdn/" } },
      })
    );
  });
  Services.prefs.setStringPref("services.settings.server", origin + "/v1");
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref("services.settings.server");
    return server.stop();
  });

  // The bundle has synthetic records. Exercise the verification boundary
  // without depending on a signed snapshot or its certificate lifetime.
  for (const id of collections) {
    const client = RemoteSettings(id);
    client.verifySignature = true;
    client.validateCollectionSignature = () => {};
  }
});

async function clear_state() {
  await Database.destroy();
  RemoteSettings._ongoingExtractBundlePromise = null;
}

add_task(async function test_bundle_is_pulled_when_get_needs_sync() {
  const client = RemoteSettings(collections[0]);
  Assert.ok(
    !(await Utils.hasLocalDump(client.bucketName, client.collectionName))
  );
  const results = await Promise.all(
    collections.map(id => RemoteSettings(id).get())
  );
  Assert.deepEqual(
    results.map(records => records.map(r => r.id)),
    [["bundle-first-record"], ["bundle-second-record"]]
  );
  Assert.equal(await client.db.getLastModified(), timestamp);
});
add_task(clear_state);

add_task(async function test_bundle_verification_receives_changeset() {
  const client = RemoteSettings(collections[0]);
  const original = client.validateCollectionSignature;
  let verified;
  client.validateCollectionSignature = (records, version, metadata) => {
    verified = { ids: records.map(r => r.id), version, metadata };
  };
  try {
    await client.get();
    Assert.deepEqual(verified, {
      ids: ["bundle-first-record"],
      version: timestamp,
      metadata: { bucket: "main", id: collections[0], flags: ["startup"] },
    });
  } finally {
    client.validateCollectionSignature = original;
  }
});
add_task(clear_state);

add_task(async function test_sync_occurs_if_collection_not_part_of_bundle() {
  const client = RemoteSettings("outside-bundle");
  await Assert.rejects(
    client.get({ emptyListFallback: false }),
    error => error instanceof RemoteSettingsClient.UnknownCollectionError
  );
});
add_task(clear_state);

add_task(async function test_concurrent_clients_isolate_signature_failure() {
  const [first, second] = collections.map(id => RemoteSettings(id));
  const original = first.validateCollectionSignature;
  let attempts = 0;
  first.validateCollectionSignature = () => {
    attempts++;
    throw new RemoteSettingsClient.InvalidSignatureError(first.identifier);
  };
  try {
    const [, records] = await Promise.all([
      Assert.rejects(
        first.get({ emptyListFallback: false }),
        error => error instanceof RemoteSettingsClient.UnknownCollectionError
      ),
      second.get({ emptyListFallback: false }),
    ]);
    Assert.equal(attempts, 1, "Concurrent clients shared one bundle import");
    Assert.equal(await first.db.getLastModified(), null);
    Assert.deepEqual(
      records.map(r => r.id),
      ["bundle-second-record"]
    );
  } finally {
    first.validateCollectionSignature = original;
  }
});
add_task(clear_state);
