# Building and testing SpiderMonkey

**The first step is to run our “bootstrap” script to help ensure you have the
right build tools for your operating system. This will also help you get a copy
of the source code. You do not need to run the “mach build” command just yet
though.**

- {doc}`/setup/linux_build`
- {doc}`/setup/windows_build`
- {doc}`/setup/macos_build`

This guide shows you how to build SpiderMonkey using `mach`, which is
Mozilla's multipurpose build tool. This replaces old guides that advised
running the "configure" script directly.

These instructions assume you have a clone of `mozilla-unified` and are
interested in building the JS shell.

## Developer (debug) build

For developing and debugging SpiderMonkey itself, it is best to have
both a debug build (for everyday debugging) and an optimized build (for
performance testing), in separate build directories. We'll start by
covering how to create a debug build.

### Setting up a MOZCONFIG

First, we will create a `MOZCONFIG` file. This file describes the characteristics
of the build you'd like `mach` to create. Since it is likely you will have a
couple of `MOZCONFIGs`, a directory like `$HOME/mozconfigs` is a useful thing to
have.

A basic `MOZCONFIG` file for doing a debug build, put into `$HOME/mozconfigs/debug` looks like this

```text
# Build only the JS shell
ac_add_options --enable-project=js

# Enable the debugging tools: Assertions, debug only code etc.
ac_add_options --enable-debug

# Enable optimizations as well so that the test suite runs much faster. If
# you are having trouble using a debugger, you should disable optimization.
ac_add_options --enable-optimize

# Use a dedicated objdir for SpiderMonkey debug builds to avoid
# conflicting with Firefox build with default configuration.
mk_add_options MOZ_OBJDIR=@TOPSRCDIR@/obj-debug-@CONFIG_GUESS@
```

To activate a particular `MOZCONFIG`, set the environment variable:

```text
export MOZCONFIG=$HOME/mozconfigs/debug
```

### Building

Once you have activated a `MOZCONFIG` by setting the environment variable
you can then ask `mach`, located in the top directory of your checkout,
to do your build:

```console
$ cd <path to mozilla-central>
$ ./mach build
```

:::{note}
If you are on Mac and baldrdash fails to compile with something similar to

```
/usr/local/Cellar/llvm/7.0.1/lib/clang/7.0.1/include/inttypes.h:30:15: fatal error: 'inttypes.h' file not found
```

This is because, starting from Mojave, headers are no longer
installed in `/usr/include`. Refer the [release
notes](https://developer.apple.com/documentation/xcode_release_notes/xcode_10_release_notes) under
Command Line Tools -> New Features

The release notes also states that this compatibility package will no longer be provided in the near
future, so the build system on macOS will have to be adapted to look for headers in the SDK

Until then, the following should help,

```
open /Library/Developer/CommandLineTools/Packages/macOS_SDK_headers_for_macOS_10.14.pk
```
:::

Once you have successfully built the shell, you can run it using `mach run`.

## Testing

Once built, you can then use `mach` to run the `jit-tests`:

```console
$ ./mach jit-test
```

Similarly you can use also run `jstests`. These include a local,
intermittently updated, copy of all [test262](https://github.com/tc39/test262/)
tests.

```console
$ ./mach jstests
```

See {doc}`Running Automated JavaScript Tests<test>` for more details.

## Optimized Builds

To switch to an optimized build, such as for performance testing, one need only
have an optimized build `MOZCONFIG`, and then activate it. An example
`$HOME/mozconfigs/optimized` `MOZCONFIG` looks like this:

```text
# Build only the JS shell
ac_add_options --enable-project=js

# Enable optimization for speed
ac_add_options --enable-optimize

# Disable debug checks to better match a release build of Firefox.
ac_add_options --disable-debug

# Use a separate objdir for optimized builds to allow easy
# switching between optimized and debug builds while developing.
mk_add_options MOZ_OBJDIR=@TOPSRCDIR@/obj-opt-@CONFIG_GUESS@
```
