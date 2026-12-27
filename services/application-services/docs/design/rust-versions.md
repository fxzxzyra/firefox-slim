# Rust version requirements

Retained Application Services components build through Firefox Slim's
[root Cargo workspace](../../../../Cargo.toml). The browser's minimum Rust
version is declared there and in
[the bootstrap requirements](../../../../python/mozboot/mozboot/util.py).
The [configure checks](../../../../build/moz.configure/rust.configure) enforce
that requirement for browser builds.

Use the toolchain selected by the browser build environment and
[Flatpak recipe](../../../../build-aux/org.mozilla.firefox.json).
Review upstream changes against these requirements when updating a component
or shared dependency. Follow the [component testing guide](../howtos/testing-a-rust-component.md)
for the retained test launcher and Gecko integration tests.
