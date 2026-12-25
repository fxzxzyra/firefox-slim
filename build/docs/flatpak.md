(flatpak)=

# Firefox Slim Flatpak Packaging

The source build is defined in `build-aux/org.mozilla.firefox.json`. It uses the
GNOME SDK and the compiler extensions declared in that manifest, then runs
`mach build` and `mach install` with `build-aux/mozconfig`.

From the source checkout, build and install it with:

```shell
flatpak-builder --user --install --install-deps-from=flathub build-dir build-aux/org.mozilla.firefox.json
flatpak run org.mozilla.firefox
```

The `flathub` remote must already be configured. The manifest includes the local
source tree, so the build uses the current checkout rather than a published
Firefox archive. Use `--run-tests` to execute its test commands during the build.

Installed executables, helpers, libraries and resources follow the configured
`/app/bin`, `/app/libexec`, `/app/lib` and `/app/share` directories. Flatpak supplies
application-scoped XDG configuration, data and cache roots. Runtime files use the
application's directory beneath `XDG_RUNTIME_DIR`.
