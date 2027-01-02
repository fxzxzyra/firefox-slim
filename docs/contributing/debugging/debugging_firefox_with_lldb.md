# Debugging Firefox with LLDB

## Launch a local build

From the source checkout, run the following command. Mach sets the build directory
and library search path before launching [LLDB](https://lldb.llvm.org/).

```bash
./mach run --debugger=lldb
```

Set breakpoints before starting the browser.

```text
(lldb) breakpoint set --name main
(lldb) run
```

## Attach to a running process

Find the process ID in `about:processes`. Replace `12345` with the ID of
the process you want to inspect.

```bash
lldb -p 12345
```

## Mozilla-specific settings

The checkout's `.lldbinit` loads the type summaries and commands described in
`python/lldbutils/README.txt`. It also sets `target.inline-breakpoint-strategy`
to `always` to resolve breakpoints in unified builds.

If LLDB did not load the file, review it and source it from the checkout root.

```text
(lldb) command source .lldbinit
```
