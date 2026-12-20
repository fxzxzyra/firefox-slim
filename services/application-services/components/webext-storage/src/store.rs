/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use crate::api::{self, StorageChanges};
use crate::db::StorageDb;
use crate::error::*;
use parking_lot::Mutex;
use serde_json::Value as JsonValue;
use std::path::Path;

/// A store is used to access `storage.sync` data. It manages an underlying
/// database connection, and exposes methods for reading and writing storage
/// items scoped to an extension ID. Each item is a JSON object, with one or
/// more string keys, and values of any type that can serialize to JSON.
///
pub struct WebExtStorageStore {
    db: Mutex<StorageDb>,
}

impl WebExtStorageStore {
    /// Creates a store backed by a database at `db_path`. The path can be a
    /// file path or `file:` URI.
    pub fn new(db_path: impl AsRef<Path>) -> Result<Self> {
        let db = StorageDb::new(db_path)?;
        Ok(Self {
            db: Mutex::new(db),
        })
    }

    /// Sets one or more JSON key-value pairs for an extension ID. Returns a
    /// list of changes, with existing and new values for each key in `val`.
    pub fn set(&self, ext_id: &str, val: JsonValue) -> Result<StorageChanges> {
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        let tx = conn.unchecked_transaction()?;
        let result = api::set(&tx, ext_id, val)?;
        tx.commit()?;
        Ok(result)
    }

    /// Returns the values for one or more keys `keys` can be:
    ///
    /// - `null`, in which case all key-value pairs for the extension are
    ///   returned, or an empty object if the extension doesn't have any
    ///   stored data.
    /// - A single string key, in which case an object with only that key
    ///   and its value is returned, or an empty object if the key doesn't
    //    exist.
    /// - An array of string keys, in which case an object with only those
    ///   keys and their values is returned. Any keys that don't exist will be
    ///   omitted.
    /// - An object where the property names are keys, and each value is the
    ///   default value to return if the key doesn't exist.
    ///
    /// This method always returns an object (that is, a
    /// `serde_json::Value::Object`).
    pub fn get(&self, ext_id: &str, keys: JsonValue) -> Result<JsonValue> {
        // Don't care about transactions here.
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        api::get(conn, ext_id, keys)
    }

    /// Returns the keys for a given extension ID.
    pub fn get_keys(&self, ext_id: &str) -> Result<JsonValue> {
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        api::get_keys(conn, ext_id)
    }

    /// Deletes the values for one or more keys. As with `get`, `keys` can be
    /// either a single string key, or an array of string keys. Returns a list
    /// of changes, where each change contains the old value for each deleted
    /// key.
    pub fn remove(&self, ext_id: &str, keys: JsonValue) -> Result<StorageChanges> {
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        let tx = conn.unchecked_transaction()?;
        let result = api::remove(&tx, ext_id, keys)?;
        tx.commit()?;
        Ok(result)
    }

    /// Deletes all key-value pairs for the extension. As with `remove`, returns
    /// a list of changes, where each change contains the old value for each
    /// deleted key.
    pub fn clear(&self, ext_id: &str) -> Result<StorageChanges> {
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        let tx = conn.unchecked_transaction()?;
        let result = api::clear(&tx, ext_id)?;
        tx.commit()?;
        Ok(result)
    }

    /// Returns the bytes in use for the specified items (which can be null,
    /// a string, or an array)
    pub fn get_bytes_in_use(&self, ext_id: &str, keys: JsonValue) -> Result<u64> {
        let db = &self.db.lock();
        let conn = db.get_connection()?;
        Ok(api::get_bytes_in_use(conn, ext_id, keys)? as u64)
    }

    /// Closes the store and its database connection.
    pub fn close(&self) -> Result<()> {
        let mut db = self.db.lock();
        db.close()
    }

}

#[cfg(test)]
pub mod test {
    use super::*;
    #[test]
    fn test_send_and_sync() {
        fn ensure_send_sync<T: Send + Sync>() {}
        ensure_send_sync::<WebExtStorageStore>();
    }

    #[test]
    fn test_concurrent_writes_preserve_all_keys() -> Result<()> {
        let store = std::sync::Arc::new(new_mem_store());
        let writers: Vec<_> = (0..8)
            .map(|index| {
                let store = std::sync::Arc::clone(&store);
                std::thread::spawn(move || {
                    store.set("shared", serde_json::json!({(index.to_string()): index}))
                })
            })
            .collect();
        for writer in writers {
            writer.join().expect("writer should finish")?;
        }
        let values = store.get("shared", JsonValue::Null)?;
        assert_eq!(values.as_object().unwrap().len(), 8);
        for index in 0..8 {
            assert_eq!(values[&index.to_string()], serde_json::json!(index));
        }
        Ok(())
    }

    pub fn new_mem_store() -> WebExtStorageStore {
        WebExtStorageStore {
            db: Mutex::new(crate::db::test::new_mem_db()),
        }
    }
}
