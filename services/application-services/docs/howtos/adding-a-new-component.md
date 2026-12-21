# Adding a retained application-services component

Create the Rust crate under `services/application-services/components` and add
it to the Firefox Slim [root Cargo workspace](../../../../Cargo.toml). Use the
workspace dependency versions and follow the [dependency guidelines](../dependency-management.md)
when introducing a library.

Components exposed to Gecko use UniFFI. Follow the existing component's API and
binding conventions, then register the component in the
[Gecko binding configuration](../../../../toolkit/components/uniffi-bindgen-gecko-js/config.toml)
and update the Rust integration, generated bindings and JavaScript consumers
together. Do not add Android or Swift packaging projects to this Linux tree.

Build through `./mach build` from the repository root. Add tests for the Rust
behavior and its Gecko consumers following the [testing guide](testing-a-rust-component.md).
