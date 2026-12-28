# Generating JavaScript bindings with UniFFI

The generator in `toolkit/components/uniffi-bindgen-gecko-js` reads UniFFI metadata from static libraries.
The JavaScript bindings run with chrome privileges. Review the API with a DOM peer before exposing new functionality.

## Adding a component

1. Define the public Rust API using UniFFI proc macros or UDL.
2. Add the crate to `components/Cargo.toml` and re-export its scaffolding in `components/lib.rs`.
3. Review the [threading model](threading.md) and configure the wrappers in `config.toml`.
4. Run `./mach uniffi generate` from the repository root.
5. List the new module in `MOZ_SRC_FILES` in `components/moz.build`. Test fixture modules belong in `tests/moz.build`.
6. Review and commit the generated modules, `toolkit/components/uniffi-js/GeneratedScaffolding.cpp` and the API reference in `docs/rust-components/api/js` together.

## Calling a component

The [FilterAdult](../api/js/filter_adult.md) constructor and lookup both run synchronously.
Pass a base domain to the lookup, as in `browser/modules/FilterAdult.sys.mjs`.

```js
import { FilterAdultComponent } from "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustFilterAdult.sys.mjs";

const filter = FilterAdultComponent.init();
const blocked = filter.contains("example.com");
```
