# NSPR

```{warning}
NSPR is a legacy library. We do not recommend using it in new projects.
It is maintained primarily for existing Mozilla code that still depends
on it; modern platform and standard-library facilities should be
preferred instead.
```

**Netscape Portable Runtime (NSPR)** provides a platform-neutral API for
system level and libc-like functions. The API is used in the Mozilla
clients, many of Red Hat's and Oracle's server applications, and other
software offerings.

In this Firefox tree, the supplied NSPR sources are in `third_party/nspr`,
and build/import integration is in `config/external/nspr`. Older standalone
NSPR documentation below uses the historical `mozilla/nsprpub` layout; those
paths are relative to the standalone checkout.

## Documentation

{doc}`about_nspr`

: This topic describes, in general terms, the goals of NSPR and a bit
  about how it does it.

{doc}`reference/index`

: The reference describes each API public macro, structure and function
  in the NSPR API.

{doc}`nspr_build_instructions`

: How to build and test the standalone library on Linux.

{doc}`listing`

: All NSPR pages

(getting-nspr)=

## Getting NSPR

Firefox builds NSPR from `third_party/nspr` by default. To use the system
library instead, add `ac_add_options --with-system-nspr` to your mozconfig.
This is the option used by the Flatpak build. Check that the development
files are available in the build environment with
`pkg-config --atleast-version=4.32 nspr`.

For the bundled library, `config/external/nspr/moz.yaml` identifies the
[upstream source](https://github.com/mozilla/nspr) and release tag.
During import, `config/external/nspr/prdepend.py` appends the release
to `third_party/nspr/config/prdepend.h` to trigger a rebuild.

See {doc}`platforms` for the Linux build layout.

## Community

View Mozilla forums:

- [Mailing list](https://lists.mozilla.org/listinfo/dev-tech-nspr)
- [Newsgroup](http://groups.google.com/group/mozilla.dev.tech.nspr)
- [RSS
  feed](http://groups.google.com/group/mozilla.dev.tech.nspr/feeds)

(related-topics)=

## Related Topics

- {doc}`/networking/index`, {doc}`/security/nss/index`

```{toctree}
:hidden:
:maxdepth: 1

listing
```
