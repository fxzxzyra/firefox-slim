# Designing a retained Rust component

For creating a crate and registering its Gecko bindings, start with
[adding a component](adding-a-new-component.md). Build and test from the
Firefox Slim root workspace using the [testing guide](testing-a-rust-component.md).

## Component API and lifetime

Keep ownership of component state, database connections and transactions in
Rust. Expose the operations needed by Gecko consumers through the existing
UniFFI integration. Update the [binding configuration](../../../../toolkit/components/uniffi-bindgen-gecko-js/config.toml),
generated bindings and consumers together when an interface changes.

The retained [WebExtStorageStore](../../components/webext-storage/src/store.rs)
provides an example of per-extension key-value operations and database ownership.
Keep the WebExtension storage contract and extension isolation when changing it.

## Persistent data

Keep schema creation and migration with the component's storage implementation.
See the [extension storage schema](../../components/webext-storage/src/schema.rs)
and [Remote Settings storage](../../components/remote_settings/src/storage.rs).
Use transactions around related updates and test failure and shutdown boundaries.

Distinguish valuable user data from downloaded caches. Migration or version
errors must not silently discard extension data or other user-owned records.
Test that current-version persistence survives reopening the database.

## Tests and maintenance

Keep Rust behavior tests alongside the component and test the corresponding
Gecko consumers. Follow the [root dependency policy](../dependency-management.md)
for shared libraries and the [Rust version requirements](../design/rust-versions.md)
for the browser build.
