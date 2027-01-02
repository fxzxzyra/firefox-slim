# TimerFirings logging

Frequent timer callbacks can wake an idle CPU. Use the `TimerFirings`
log to identify callbacks to investigate alongside a [power profile](power_profiling_overview.md).

## Recording

From the source tree, start Firefox with debug logging for this module:

```sh
MOZ_LOG=TimerFirings:4 ./mach run 2>timers.log
```

Reproduce the workload, then close Firefox. Compare runs of equal duration.
A log entry includes the process ID, callback kind, timer type, configured
delay in milliseconds and callback name. For example, after the log prefix:

```text
[6775]      fn timer (ONE_SHOT  ,   250 ms): ExampleCallback
```

The delay describes the schedule. To measure the time spent in a callback,
use the [Gecko Profiler](/tools/profiler/index.md).

## Counting callbacks

Group firings across threads and processes by callback kind, timer type,
delay and name:

```sh
sed -nE 's/^.*\[[0-9]+\] +((fn|iface|obs|closure) timer \(.*)$/\1/p' timers.log |
  sort | uniq -c | sort -nr
```

Look for frequent one-shot timers that reschedule themselves as well as
repeating timers. Check the original log for the process IDs responsible
for the most frequent callbacks.
