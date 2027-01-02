# Debugging Firefox with Valgrind

```{eval-rst}
+--------------------------------------------------------------------+
| This page is an import from MDN and the contents might be outdated |
+--------------------------------------------------------------------+
```

This page describes how to use Valgrind (specifically, its Memcheck
tool) to find memory errors.

## Where to get Valgrind

Install Valgrind from your Linux distribution or download it from
[the Valgrind project](https://valgrind.org/).

Make sure you have Valgrind 3.14 or later, version 3.16.1 is known to work,
3.13.0 did not. Newer versions tend to have better compatibility with both
Firefox's JITs and newer toolchain components (compiler, libc and linker
versions).

## Basics

### Build

Build Firefox with the following options, which maximize speed and
accuracy.

```
ac_add_options --disable-jemalloc
ac_add_options --disable-strip
ac_add_options --enable-valgrind
ac_add_options --enable-optimize="-g -O2"
ac_add_options --disable-sandbox
```

### Run

Programs run much more slowly under Valgrind. Start with a small test case
and use the following options.

```
--smc-check=all-non-file --vex-iropt-register-updates=allregs-at-mem-access --show-mismatched-frees=no --read-inline-info=yes
```

The `--smc-check` and `--vex-iropt-register-updates` options are
necessary to avoid crashes in JIT-generated code.

The `--show-mismatched-frees` option is necessary due to inconsistent
inlining of `new` and `delete` -- i.e. one gets inlined but the
other doesn't -- which lead to false-positive mismatched-free errors.

The `--read-inline-info` option improves stack trace readability in
the presence of inlining.

Also, run with the following environment variable set.

```
G_SLICE=always-malloc
```

This is necessary to get the Gnome system libraries to use plain
`malloc` instead of pool allocators.

## Advanced usage

### Shared suppression files

{searchfox}`/build/valgrind/ <build/valgrind/>`
contains the suppression files used by the periodic Valgrind jobs on
Treeherder. Some of these files are platform-specific.

### Running mochitests under Valgrind?

To run a mochitest under Valgrind, use the following command.

```bash
./mach mochitest --debugger="valgrind" --debugger-args="$VALGRIND_OPTIONS" relative/path/to/tests
```

Where `$VALGRIND_OPTIONS` are the options described
{doc}`above <debugging_firefox_with_valgrind>`. You might also
need `--trace-children=yes` to trace into child processes.

As of December 2014 it is possible to do a complete run of
mochitests-plain on Valgrind in about 8 CPU hours on a Core i4910
(Haswell) machine. Maximum process size is 5.4G, of which about 80% is
in memory. Runs of small subsets of mochitests take far less memory.

### Bits and pieces

For un-released Linux distros (Fedora Rawhide, etc.) you'll need to use
a version of Valgrind trunk build, because fixes for the latest gcc and
glibc versions appear there first. Without them you'll be flooded with
false errors from Memcheck, and have debuginfo reading problems.

On Linux, code compiled by LLVM at high optimisation levels can cause
Memcheck to report false uninitialised value errors. See
[here](https://bugs.kde.org/show_bug.cgi?id=242137#c3) for an easy
workaround.

You can make stack traces easier to read by asking for source file names
to be given relative to the root of your source tree. Do this by using
`--fullpath-after=` to specify the rightmost part of the absolute path
that you don't want to see. For example, if your source tree is rooted
at `/home/sewardj/MC-20-12-2014`, use `--fullpath-after=2014/` to
get path names relative to the source directory.

The `--track-origins=yes` slows down Valgrind greatly, so don't use it
unless you are hunting down a specific uninitialised value error. But if
you are hunting down such an error, it's extremely helpful and worth
waiting for.

## Additional help

The [Valgrind Quick Start
Guide](http://www.valgrind.org/docs/manual/quick-start.html) is short
and worth reading. The [User
Manual](https://valgrind.org/docs/manual/manual.html) is also useful.

If Valgrind asserts, crashes, doesn't do what you expect, or otherwise
acts up, first of all read this page and make sure you have both Firefox
and Valgrind correctly configured. If that's all OK, try using the
[Valgrind trunk from
SVN](http://www.valgrind.org/downloads/repository.html). Oftentimes
bugs are fixed in the trunk before most users fall across them. If that
doesn't help, consider [filing a bug
report](http://www.valgrind.org/support/bug_reports.html), and/or
mailing Julian Seward or Nick Nethercote.
