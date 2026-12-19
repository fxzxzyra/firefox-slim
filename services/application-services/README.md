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
The inherited automation and book documentation refer to the separate upstream
repository and its mozilla-central integration, not this downstream's build.
