/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use crate::error::*;
use crate::schema::WebExtStorageMigration;
use rusqlite::{Connection, OpenFlags};
use sql_support::open_database::open_database_with_flags;
use sql_support::path::normalize_database_path;
use std::path::Path;

pub struct StorageDb {
    connection: Option<Connection>,
}

impl StorageDb {
    pub fn new(db_path: impl AsRef<Path>) -> Result<Self> {
        Self::open(normalize_database_path(db_path)?)
    }

    #[cfg(test)]
    pub fn new_memory(name: &str) -> Result<Self> {
        Self::open(format!("file:{name}?mode=memory&cache=shared"))
    }

    fn open(db_path: impl AsRef<Path>) -> Result<Self> {
        let flags = OpenFlags::SQLITE_OPEN_NO_MUTEX
            | OpenFlags::SQLITE_OPEN_URI
            | OpenFlags::SQLITE_OPEN_CREATE
            | OpenFlags::SQLITE_OPEN_READ_WRITE;
        let connection = open_database_with_flags(db_path, flags, &WebExtStorageMigration)?;
        Ok(Self {
            connection: Some(connection),
        })
    }

    pub fn close(&mut self) -> Result<()> {
        if let Some(connection) = self.connection.take() {
            if let Err((connection, error)) = connection.close() {
                self.connection = Some(connection);
                return Err(error.into());
            }
        }
        Ok(())
    }

    pub fn get_connection(&self) -> Result<&Connection> {
        self.connection
            .as_ref()
            .ok_or(Error::DatabaseConnectionClosed)
    }
}

#[cfg(test)]
pub mod test {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static COUNTER: AtomicUsize = AtomicUsize::new(0);

    pub fn new_mem_db() -> StorageDb {
        error_support::init_for_tests();
        let id = COUNTER.fetch_add(1, Ordering::Relaxed);
        StorageDb::new_memory(&format!("webext-storage-{id}")).expect("should open database")
    }

    #[test]
    fn test_close_is_final_and_idempotent() -> Result<()> {
        let mut db = new_mem_db();
        db.get_connection()?.execute(
            "INSERT INTO extension_data VALUES (?1, ?2)",
            ["extension", "{}"],
        )?;
        db.close()?;
        assert!(matches!(
            db.get_connection(),
            Err(Error::DatabaseConnectionClosed)
        ));
        db.close()?;
        Ok(())
    }
}
