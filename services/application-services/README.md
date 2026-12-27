# Application services

These Firefox product components are maintained directly in Firefox Slim,
alongside their Necko adapter. They are not an independently replaceable
third-party dependency bundle.

The imported source is Mozilla application-services revision
`2ab0f8297e1326d766ac54dbe124d73297c73c41` (2026-11-04), from
https://github.com/mozilla/application-services. Original copyright and license
notices, including `LICENSE`, are preserved.

Integrate reviewed upstream commits into the retained components directly;
do not replace this directory through `mach vendor`. Ordinary external
libraries remain under `third_party/rust` at the versions supplied by Firefox.
Use the [build guide](docs/building.md) and [Rust testing guide](docs/howtos/testing-a-rust-component.md)
for this tree. Historical architectural decision records retain their upstream
context.
