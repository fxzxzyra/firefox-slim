# SQLite connection setup

Connection setup and schema migration belong to the component that owns the
database. Use the current implementations as the source of configuration values:

* [Remote Settings schema initialization](../../components/remote_settings/src/schema.rs)
  sets `temp_store = 2` and `journal_mode = WAL` when preparing a connection.
* [Extension storage](../../components/webext-storage/src/db.rs) owns its connection
  and initializes the [component schema](../../components/webext-storage/src/schema.rs).
* [Shared database opening](../../components/support/sql/src/open_database.rs)
  provides the initializer and version-management helpers used by components.

Keep connection pragmas and component schema versions distinct. Check the
relevant storage tests when changing either, including reopening and failed
migration behavior. Valuable local data must survive errors in migration or
version selection.
