# Debugging a minidump

Use a private copy of the dump from {doc}`capturing_minidump` and the
symbols generated for the exact build that crashed. A different build
of the same version can have different module identifiers.

## Read a stack trace

Run [minidump-stackwalk](https://github.com/rust-minidump/rust-minidump)
with the dump and the directory containing the Breakpad symbols.

```sh
minidump-stackwalk /path/to/report.dmp /path/to/symbols
```

Locate the crashing thread and check which frames have function names.
If you see only module names and offsets, check that the symbols match
the loaded libraries.

For automated tests, set `MINIDUMP_STACKWALK` to the executable path.
The usual location under the default Mach state directory is
`~/.mozbuild/minidump-stackwalk/minidump-stackwalk`. Check the log for
a missing executable or a nonzero exit status. A successful stack walk
can still have missing symbols. If the harness killed a process after a
timeout, use the stacks to investigate where the process was waiting.

## Using minidump-2-core on Linux

The [Breakpad
source](https://chromium.googlesource.com/breakpad/breakpad/+/master/)
contains a tool called
[minidump-2-core](https://chromium.googlesource.com/breakpad/breakpad/+/master/src/tools/linux/md2core/),
which converts Linux minidumps into core files. If you checkout and
build Breakpad, the binary will be at
`src/tools/linux/md2core/minidump-2-core`. Running the binary with the
path to a Linux minidump will generate a core file on stdout which can
then be loaded in gdb as usual. Use the matching Firefox binaries and debug symbols.

The `minidump-2-core` source does not currently handle processing
minidumps from a different CPU architecture than the system it was
built for. If you want to use it on an ARM dump, for example, you may
need to build the tool for ARM and run it under QEMU.

## Using other tools to inspect minidump data

Ted has a few tools that can be built against an already-built copy of
Breakpad to do more targeted inspection. All of these tools assume you
have checked out their source in a directory next to the breakpad
checkout, and that you have built Breakpad in an objdir named
`obj-breakpad` at the same level.

- [stackwalk-http](https://hg.mozilla.org/users/tmielczarek_mozilla.com/stackwalk-http/)
  is a version of the breakpad's minidump_stackwalk that can fetch symbols
  over HTTP, and also has the Mozilla symbol server URL baked in. If you
  run it like `stackwalk /path/to/dmp /tmp/syms` it will print the stack
  trace and save the symbols it downloaded in `/tmp/syms`. Note that
  symbols are only uploaded to the symbol server for nightly and
  release builds, not per-change builds.
- [dump-lookup](https://hg.mozilla.org/users/tmielczarek_mozilla.com/dump-lookup/)
  takes a minidump and prints values on the stack that are potential
  return addresses. This is useful when a stack trace looks truncated
  or otherwise wrong. It needs symbol files to produce useful output,
  so you will generally want to have run `stackwalk-http` to download
  them first.
- [get-minidump-instructions](https://hg.mozilla.org/users/tmielczarek_mozilla.com/get-minidump-instructions/)
  retrieves and displays the memory range surrounding the faulting
  instruction pointer from a minidump. You will almost always want to
  run it with the `--disassemble` option, which will make it send the
  bytes through `objdump` to display the disassembled instructions.
  If you also give it a path to symbols (see `stackwalk-http` above)
  it can download the matching source files from hg.mozilla.org and
  display source interleaved with the disassembly.
- [minidump-modules](http://hg.mozilla.org/users/tmielczarek_mozilla.com/minidump-modules)
  takes a minidump and prints the list of modules from the crashed
  process. It will print the full path to each module, whereas the
  Socorro UI only prints the filename for each module for privacy
  reasons. It also accepts a -v option to print the debug ID for each
  module, and a -d option to print relative paths to the symbol files
  that would be used instead of the module filenames.
