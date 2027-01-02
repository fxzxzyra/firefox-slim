# Building with debug symbols

## Building Firefox with symbols

The compiler generates debug information by default on Linux. Check your
[mozconfig](configuring_build_options.md) for `--disable-debug-symbols`.
The Flatpak configuration in `build-aux/mozconfig` uses this option.
For local debugging, remove it from your local configuration or replace
it with an explicit choice of compiler flags.

```sh
ac_add_options --enable-debug-symbols=-g3
```

An explicit flag value takes precedence over `MOZ_DEBUG_FLAGS`. Rebuild
with `./mach build` after changing the configuration.

## Breakpad symbol files

With crash reporting enabled, generate a [Breakpad](/crash-reporting/index.md)
symbol archive from the same build as the executable.

```sh
./mach buildsymbols
```

For local use, see {doc}`/contributing/debugging/local_symbols`.
The `uploadsymbols` target requires `MOZ_ENABLE_FULL_SYMBOLS`. See
{searchfox}`toolkit/crashreporter/tools/upload_symbols.py` for its
environment variables.

## `make package`

Packaging normally strips the binaries. To keep debugging information
in the packaged binaries, add this option to your mozconfig.

```sh
ac_add_options --disable-install-strip
```
