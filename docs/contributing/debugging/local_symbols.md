# Symbolicating Linux stacks locally

To resolve addresses in a {doc}`refcount log </performance/memory/refcount_tracing_and_balancing>`,
use the binaries and Breakpad symbols from the build that produced the
log. Extract the application and symbols into separate directories.
Keep the symbols directory structure intact.

Compare the paths in the stack frames with the extracted files.
For example, if the log refers to the build worker's application
directory, replace that prefix on the way into the symbolicator.
Run this from the source root, substituting the actual paths.

```sh
export BREAKPAD_SYMBOLS_PATH=/path/to/symbols
sed 's|/builds/worker/workspace/build/application/firefox/|/path/to/firefox/|g' stacks.log |
  python3 tools/rb/fix_stacks.py > fixed.log
```

If the paths already match, redirect the log straight into the script.
If a frame still shows an address, check the individual filename too.
For example, a worker's `firefox` may correspond to a local `firefox-bin`.

For {doc}`/performance/memory/dmd`, set the same `BREAKPAD_SYMBOLS_PATH`
before running `dmd.py`. It passes the directory to the symbolicator
when it exists and uses JSON mode for DMD data. Work on a copy of the
input file because DMD rewrites the stacks in place.
