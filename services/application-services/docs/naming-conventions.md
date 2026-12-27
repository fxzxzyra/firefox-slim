# Naming retained components

Follow the Rust conventions used by the surrounding component: `snake_case`
for modules, functions and variables; `UpperCamelCase` for types and traits;
and `SCREAMING_SNAKE_CASE` for constants.

Choose names for the behavior retained in Firefox Slim. Keep established names
when their responsibility is unchanged. The retained
[WebExtStorageStore](../components/webext-storage/src/store.rs) is an example of
a component API named for its storage responsibility.

Keep Rust declarations, UniFFI interfaces, generated bindings and Gecko callers
consistent when changing a name. Preserve externally visible API contracts,
including WebExtension identities and settings precedence.

See the [component design guide](howtos/building-a-rust-component.md) and
[Gecko binding configuration](../../../toolkit/components/uniffi-bindgen-gecko-js/config.toml)
for the current integration.
