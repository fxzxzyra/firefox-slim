# Building and testing SpiderMonkey

Follow the {doc}`Linux setup guide </setup/linux_build>` to prepare your
checkout. Choose **SpiderMonkey JavaScript engine** when running
`./mach bootstrap`. You can build the JS shell independently of the browser.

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
$ ./mach build
```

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
