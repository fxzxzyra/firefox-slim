# Building retained application services

The retained components are members of the Firefox Slim root Cargo workspace.
Build them through the browser build from the repository root:

```sh
./mach build
```

The [root workspace](../../../Cargo.toml) declares the components and shared
dependencies. The [Flatpak build configuration](../../../build-aux/mozconfig)
selects the supported Linux build and runtime libraries.

Use the [component testing guide](howtos/testing-a-rust-component.md) when
changing a retained component or its Gecko integration.
