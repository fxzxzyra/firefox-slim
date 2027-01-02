# Capturing a minidump

A minidump records the state of a process at the time of a crash. It can
contain private data from memory, including page contents and credentials.
Keep it private. Never attach a dump to a public bug report.

## Capture a crash

For a local build with crash reporting enabled, start Firefox with

```sh
./mach run --enable-crash-reporter
```

Reproduce the crash and note the time and the affected process. Before
submitting a report, save a private copy of the dump if you need it for
local analysis. See {doc}`stacktrace_report` for report locations and
{doc}`debugging_a_minidump` for instructions on reading the dump.

## Identify the affected process

If all windows close and the crash reporter opens, the main process
likely crashed.

```{image} img/crashreporter.png
```

A tab crash page indicates a content process crash.

```{image} img/tabcrashed.png
```

Other symptoms can help narrow down the process to investigate. Rendering
may be disrupted briefly while Firefox restarts the GPU process.

```{image} img/crash-gpu.png
```

An information bar may indicate a Gecko Media Plugin (GMP) crash.

```{image} img/crash-gmp.png
```

Playback may stop if the Remote Data Decoder (RDD) process crashes.

```{image} img/crash-rdd.png
```

## Inspect a hang

A hang alone does not trigger the crash reporter. Open `about:processes`
before reproducing the hang and note the process ID (PID) for the
affected tab or service. Check the PID again if the process restarts.

```{image} img/about-processes.png
```

If your system allows debugger attachment, run `gdb -p PID` with the
actual PID. Use `thread apply all bt` to capture all thread stacks, then
`detach` to resume execution. Review the output for private information
before sharing it. See {doc}`debugging_firefox_with_gdb`.
