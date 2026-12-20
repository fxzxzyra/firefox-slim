/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  extensionStorageSync: "resource://gre/modules/ExtensionStorageSync.sys.mjs",
  Sqlite: "resource://gre/modules/Sqlite.sys.mjs",
  WebExtStorageStore:
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustWebextstorage.sys.mjs",
  UnexpectedError:
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustWebextstorage.sys.mjs",
  QuotaError:
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustWebextstorage.sys.mjs",
});

const { storageSyncService } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionStorageComponents.sys.mjs"
);

const SYNC_QUOTA_BYTES = 102400;

add_task(async function setup_storage_sync() {
  // So that we can write to the profile directory.
  do_get_profile();
});

add_task(async function test_storage_sync_service() {
  const service = extensionStorageSync;
  {
    // mocking notifyListeners so we have access to the return value of `service.set`
    service.notifyListeners = (extId, changeSet) => {
      equal(extId, "ext-1");
      let expected = {
        hi: {
          newValue: "hello! 💖",
        },
        bye: {
          newValue: "adiós",
        },
      };

      deepEqual(
        [changeSet],
        [expected],
        "`set` should notify listeners about changes"
      );
    };

    let newValue = {
      hi: "hello! 💖",
      bye: "adiós",
    };

    // finalling calling `service.set` which asserts the deepEqual in the above mocked `notifyListeners`
    await service.set({ id: "ext-1" }, newValue);
  }

  {
    service.notifyListeners = (_extId, _changeSet) => {
      console.log(`NOTIFY LISTENERS`);
    };

    let expected = {
      hi: "hello! 💖",
    };

    let value = await service.get({ id: "ext-1" }, ["hi"]);
    deepEqual(value, expected, "`get` with key should return value");

    let expected2 = {
      hi: "hello! 💖",
      bye: "adiós",
    };

    let allValues = await service.get({ id: "ext-1" }, null);
    deepEqual(
      allValues,
      expected2,
      "`get` without a key should return all values"
    );
  }

  {
    service.notifyListeners = (extId, changeSet) => {
      console.log("notifyListeners", extId, changeSet);
    };

    let newValue = {
      hi: "hola! 👋",
    };

    await service.set({ id: "ext-2" }, newValue);
    await service.clear({ id: "ext-1" });
    let allValues = await service.get({ id: "ext-1" }, null);
    deepEqual(allValues, {}, "clear removed ext-1");

    let allValues2 = await service.get({ id: "ext-2" }, null);
    let expected = { hi: "hola! 👋" };
    deepEqual(allValues2, expected, "clear didn't remove ext-2");
    // We need to clear data for ext-2 too, so later tests don't fail due to
    // this data.
    await service.clear({ id: "ext-2" });
  }
});

add_task(async function test_storage_sync_quota() {
  const service = await storageSyncService.getStorageAreaInstance();
  await service.clear("ext-1");
  await service.set("ext-1", JSON.stringify({ x: "hi" }));
  await service.set("ext-1", JSON.stringify({ longer: "value" }));

  let v1 = await service.getBytesInUse("ext-1", '"x"');
  Assert.equal(v1, 5); // key len without quotes, value len with quotes.
  let v2 = await service.getBytesInUse("ext-1", "null");
  // 5 from 'x', plus 'longer' (6 for key, 7 for value = 13) = 18.
  Assert.equal(v2, 18);

  await Assert.rejects(
    service.set(
      "ext-1",
      JSON.stringify({
        big: "x".repeat(SYNC_QUOTA_BYTES),
      })
    ),
    QuotaError,
    "should reject with QuotaError"
  );
});

// Test trying to storing invalid JSON
//
// The main test is that this doesn't crash the browser:
// https://bugzilla.mozilla.org/show_bug.cgi?id=1989840
add_task(async function test_invalid_json() {
  const service = await storageSyncService.getStorageAreaInstance();
  await service.clear("ext-1");
  await Assert.rejects(
    service.set("ext-1", "{invalid-json"),
    /Failed to convert arg 'val'/,
    "should reject invalid JSON"
  );
});

// Test sending deeply-nested objects
//
// Right now this fails, although it doesn't need to.
// The current FFI conversion parses the complete JSON object.
//
// Let's wait for getting more info before doing anything though:
// https://bugzilla.mozilla.org/show_bug.cgi?id=1990313
add_task(async function test_storage_sync_recursion_limit() {
  const service = await storageSyncService.getStorageAreaInstance();
  await service.clear("ext-1");
  // Construct an object with lots of nested fields
  const obj = {};
  let current = obj;
  for (let i = 0; i < 127; i++) {
    const next = {};
    current.foo = next;
    current = next;
  }
  await Assert.rejects(
    service.set("ext-1", JSON.stringify(obj)),
    /Failed to convert arg 'val'/,
    "should reject deeply-nested JSON"
  );
});

add_task(async function test_legacy_database_keeps_local_extension_data() {
  const path = PathUtils.join(
    PathUtils.profileDir,
    "legacy-extension-storage.sqlite"
  );
  const values = { nullable: null, unicode: "中文", large: "x".repeat(110000) };
  const other = { isolated: [1, 2] };
  let db = await Sqlite.openConnection({ path });
  try {
    for (const sql of [
      "CREATE TABLE storage_sync_data(ext_id TEXT NOT NULL PRIMARY KEY, data TEXT, sync_change_counter INTEGER NOT NULL DEFAULT 1)",
      "CREATE TABLE storage_sync_mirror(guid TEXT NOT NULL PRIMARY KEY, ext_id TEXT UNIQUE, data TEXT)",
      "CREATE TABLE meta(key TEXT PRIMARY KEY, value NOT NULL) WITHOUT ROWID",
      "PRAGMA user_version=2",
    ]) {
      await db.execute(sql);
    }
    for (const [id, data] of [
      ["migrated", values],
      ["other", other],
    ]) {
      await db.execute("INSERT INTO storage_sync_data VALUES (:id, :data, 7)", {
        id,
        data: JSON.stringify(data),
      });
    }
    await db.execute(
      "INSERT INTO storage_sync_data VALUES ('deleted', NULL, 1)"
    );
    await db.execute(
      "INSERT INTO storage_sync_mirror VALUES ('remote', 'migrated', '{}')"
    );
    await db.execute("INSERT INTO meta VALUES ('last_sync', 123)");
  } finally {
    await db.close();
  }

  const store = await WebExtStorageStore.init(path);
  try {
    Assert.deepEqual(
      JSON.parse(await store.get("migrated", "null")),
      values,
      "Migration retains JSON null, Unicode and previously oversized values"
    );
    Assert.deepEqual(JSON.parse(await store.get("other", "null")), other);
    Assert.deepEqual(JSON.parse(await store.get("deleted", "null")), {});
    await Assert.rejects(
      store.set("migrated", '{"extra":1}'),
      QuotaError,
      "New writes enforce the quota after migration"
    );
    Assert.deepEqual(
      JSON.parse(await store.get("migrated", "null")),
      values,
      "A rejected write leaves existing values intact"
    );
    await store.remove("migrated", '"large"');
    Assert.deepEqual(JSON.parse(await store.get("migrated", "null")), {
      nullable: null,
      unicode: "中文",
    });
    await store.clear("migrated");
    Assert.deepEqual(
      JSON.parse(await store.get("other", "null")),
      other,
      "Clearing one extension preserves the other extension's data"
    );
  } finally {
    await store.close();
  }

  await Assert.rejects(
    store.get("other", "null"),
    UnexpectedError,
    "A closed store rejects further operations"
  );
  await store.close();

  db = await Sqlite.openConnection({ path });
  try {
    const tables = await db.execute(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    );
    Assert.deepEqual(
      tables.map(row => row.getResultByName("name")),
      ["extension_data"],
      "Obsolete synchronization storage is removed"
    );
    const version = await db.execute("PRAGMA user_version");
    Assert.equal(version[0].getResultByIndex(0), 3);
    const rows = await db.execute(
      "SELECT ext_id FROM extension_data ORDER BY ext_id"
    );
    Assert.deepEqual(
      rows.map(row => row.getResultByName("ext_id")),
      ["other"],
      "Cleared data and old tombstones leave no rows behind"
    );
  } finally {
    await db.close();
  }

  const reopened = await WebExtStorageStore.init(path);
  try {
    Assert.deepEqual(
      JSON.parse(await reopened.get("other", "null")),
      other,
      "The upgraded database reopens with its remaining data"
    );
    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        reopened.set("concurrent", JSON.stringify({ [index]: index }))
      )
    );
    Assert.deepEqual(
      JSON.parse(await reopened.get("concurrent", "null")),
      Object.fromEntries(
        Array.from({ length: 8 }, (_, index) => [String(index), index])
      ),
      "Concurrent writes to one extension preserve every key"
    );
    await reopened.clear("concurrent");
  } finally {
    await reopened.close();
  }
});
