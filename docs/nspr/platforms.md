# NSPR platforms

## Linux builds

Firefox selects the NSPR implementation in `build/moz.configure/nspr.configure`.
With {ref}`system NSPR <getting-nspr>`, the compiler and linker flags come
from `pkg-config`. For the bundled sources, Firefox uses the build files
in `config/external/nspr`:

- `pr` builds the runtime (`nspr4`), including POSIX threads and Linux
  platform code in `pr/src/md/unix/linux.c`.
- `ds` builds the data structures library (`plds4`).
- `libc` builds the C library helpers (`plc4`).

The standalone JavaScript shell can be built without NSPR. To select
NSPR explicitly, use either `--enable-nspr-build` for the bundled sources
or `--with-system-nspr` for the installed library.

To build NSPR independently of Firefox, see {doc}`nspr_build_instructions`.
