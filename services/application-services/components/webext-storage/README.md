# WebExtension storage

This component provides the local database for the extension `storage.sync` API.
Each extension ID owns a JSON key-value map. Reads, writes, change notifications
and the API's quotas remain available without a Firefox account.

`WebExtStorageStore` is exposed through UniFFI. The extension storage service owns
one store and closes it during profile shutdown. A mutex serializes access to its
SQLite connection; callers execute database operations off the main thread.

Schema version 3 stores only extension data. Opening a version 1 or 2 database
preserves all local JSON payloads, including values above the current quota,
and removes obsolete remote mirrors, tombstones and synchronization metadata
within the database migration transaction. Removing an extension's last key
or clearing its data deletes its row.

The Rust API and migration tests cover quotas, JSON values, change notifications,
data retention, rollback and database shutdown. Gecko's extension storage tests
exercise the public API and the UniFFI consumer.
