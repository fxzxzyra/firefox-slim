# ICU4X

This file documents the integration and update procedure for [ICU4X](https://github.com/unicode-org/icu4x).

## Building with ICU4X

ICU4X is enabled by default with `--enable-icu4x`. Its Rust features are selected in
`js/src/rust/shared/Cargo.toml`. The root `Cargo.toml` redirects `icu_capi` to the
Firefox-patched source in `third_party/icu_capi`.

## Source and data ownership

`third_party/icu_capi` contains the imported crate, its bindings, license and
source metadata. Firefox's import script and patches remain in `intl`.

ICU4X uses the `compiled_data` feature. Gecko generates custom segmenter data in
`intl/icu_segmenter_data/data` to omit dictionaries it does not use, and search
collation data in `third_party/rust/icu_collator_data/data`.

## Updating ICU4X

Run `intl/update-icu4x.sh` with an ICU4X repository URL and revision. Optional
arguments select the CLDR version, ICU export release, `icu_capi` crate version
and ICU export archive filename. The script's usage message lists the current
defaults and an example.

The script imports the crate into `third_party/icu_capi`, records its version,
source revision and license in `moz.yaml`, applies `intl/icu4x-patches`, and
regenerates the custom data. Review the root Cargo overrides and update the root
`Cargo.lock` when updating the dependency versions.

## C/C++ FFI

C++ consumers in the internationalization components, line breaking and
SpiderMonkey use the headers in `third_party/icu_capi/bindings/cpp`. The Rust
`compiled_data` features provide the embedded data used by these interfaces.

## Adding ICU4X features

1. Add the required feature to `icu_capi` in `js/src/rust/shared/Cargo.toml`.
2. Review whether the Firefox patch to `third_party/icu_capi/Cargo.toml` needs to
   enable the new crate's `compiled_data` feature.
3. Make any required source changes in a Git worktree and export the resulting
   patch with Git into `intl/icu4x-patches`. Keep paths relative to the repository
   root for the import script's `-p1` application.
4. Update `intl/update-icu4x.sh` if the feature needs custom generated data.
