/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use rusqlite::{Connection, Transaction};
use sql_support::open_database::{
    ConnectionInitializer, Error as MigrationError, Result as MigrationResult,
};

const CREATE_SCHEMA_SQL: &str = include_str!("../sql/create_schema.sql");
const UPGRADE_TO_LOCAL_STORAGE_SQL: &str = include_str!("../sql/upgrade_to_local_storage.sql");

pub struct WebExtStorageMigration;

impl ConnectionInitializer for WebExtStorageMigration {
    const NAME: &'static str = "webext storage db";
    const END_VERSION: u32 = 3;

    fn prepare(&self, conn: &Connection, _db_empty: bool) -> MigrationResult<()> {
        conn.execute_batch("PRAGMA temp_store = 2; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        conn.set_prepared_statement_cache_capacity(128);
        Ok(())
    }

    fn init(&self, db: &Transaction<'_>) -> MigrationResult<()> {
        db.execute_batch(CREATE_SCHEMA_SQL)?;
        Ok(())
    }

    fn upgrade_from(&self, db: &Transaction<'_>, version: u32) -> MigrationResult<()> {
        match version {
            1 => drop_sync_metadata(db),
            2 => {
                db.execute_batch(CREATE_SCHEMA_SQL)?;
                db.execute_batch(UPGRADE_TO_LOCAL_STORAGE_SQL)?;
                drop_sync_metadata(db)
            }
            _ => Err(MigrationError::IncompatibleVersion(version)),
        }
    }
}

fn drop_sync_metadata(db: &Connection) -> MigrationResult<()> {
    db.execute_batch("DROP TABLE IF EXISTS storage_sync_mirror; DROP TABLE IF EXISTS meta;")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api;
    use crate::error::Result;
    use serde_json::{json, Value};
    use sql_support::open_database::test_utils::MigratedDatabaseFile;

    const V1: &str = include_str!("../sql/tests/create_schema_v1.sql");
    const V2: &str = include_str!("../sql/tests/create_schema_v2.sql");

    #[test]
    fn test_create_schema_twice() -> Result<()> {
        let db = crate::db::test::new_mem_db();
        db.get_connection()?.execute_batch(CREATE_SCHEMA_SQL)?;
        Ok(())
    }

    #[test]
    fn test_upgrade_preserves_local_data_and_discards_sync_metadata() -> Result<()> {
        for schema in [V1, V2] {
            let file = MigratedDatabaseFile::new(WebExtStorageMigration, schema);
            let db = file.open();
            let values = json!({"null": null, "unicode": "中文", "large": "x".repeat(110_000)});
            db.execute("INSERT INTO storage_sync_data(ext_id, data, sync_change_counter) VALUES (?1, ?2, 42)",
                rusqlite::params!["ext-id-1", values.to_string()])?;
            db.execute("INSERT INTO storage_sync_data(ext_id, data) VALUES (?1, ?2)",
                ["ext-id-2", r#"{"other":true}"#])?;
            db.execute("INSERT INTO storage_sync_data(ext_id, data) VALUES ('deleted', NULL)", [])?;
            drop(db);
            file.run_all_upgrades();
            file.assert_schema_matches_new_database();
            let db = file.open();
            assert_eq!(api::get(&db, "ext-id-1", Value::Null)?, values);
            assert_eq!(api::get(&db, "ext-id-2", Value::Null)?, json!({"other": true}));
            assert_eq!(api::get(&db, "deleted", Value::Null)?, json!({}));
            let tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")?
                .query_map([], |row| row.get::<_, String>(0))?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            assert_eq!(tables, ["extension_data"]);
            let tx = db.unchecked_transaction()?;
            api::clear(&tx, "ext-id-1")?;
            tx.commit()?;
            let rows: u32 = db.query_row("SELECT count(*) FROM extension_data WHERE ext_id='ext-id-1'", [], |row| row.get(0))?;
            assert_eq!(rows, 0);
            assert_eq!(api::get(&db, "ext-id-2", Value::Null)?, json!({"other": true}));
        }
        Ok(())
    }

    #[test]
    fn test_failed_upgrade_rolls_back() -> Result<()> {
        let mut db = Connection::open_in_memory()?;
        db.execute_batch(V2)?;
        db.execute("INSERT INTO storage_sync_data(ext_id, data) VALUES (?1, ?2)",
            ["extension", r#"{"saved":true}"#])?;
        {
            let tx = db.transaction()?;
            tx.execute_batch(CREATE_SCHEMA_SQL)?;
            tx.execute("INSERT INTO extension_data VALUES (?1, ?2)", ["extension", "{}"])?;
            assert!(WebExtStorageMigration.upgrade_from(&tx, 2).is_err());
        }
        let saved: String = db.query_row("SELECT data FROM storage_sync_data WHERE ext_id='extension'", [], |row| row.get(0))?;
        assert_eq!(saved, r#"{"saved":true}"#);
        let new_tables: u32 = db.query_row("SELECT count(*) FROM sqlite_master WHERE name='extension_data'", [], |row| row.get(0))?;
        assert_eq!(new_tables, 0);
        Ok(())
    }
}
