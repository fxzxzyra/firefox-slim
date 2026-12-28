# PerfStats

PerfStats is a framework for the low-overhead selective collection of internal performance metrics.
The results are accessible through ChromeUtils, Browsertime output, and in select performance tests.

## Adding a new PerfStat

Define the new PerfStat by adding it to `FOR_EACH_PERFSTATS_METRIC` in [PerfStats.h](../../mozglue/misc/PerfStats.h).
Then, in C++ code, wrap execution in an RAII object, e.g.

```
PerfStats::AutoMetricRecording<PerfStats::Metric::MyMetric> recording;
```

or call the following function manually:

```
PerfStats::RecordMeasurement(PerfStats::Metric::MyMetric, duration);
```

For incrementing counters, use the following:

```
PerfStats::RecordMeasurementCounter(PerfStats::Metric::MyMetric, incrementCount);
```

[Here's an example of a patch where a new PerfStat was added and used.](https://hg.mozilla.org/mozilla-central/rev/3e85a73d1fa5c816fdaead66ecee603b38f9b725)

## Enabling collection

To enable collection, use `ChromeUtils.setPerfStatsFeatures(array<string> metrics)`, where passing an empty array disables all metrics. Pass an array of metric names corresponding to the `Metric` enum values, e.g. `["Rasterizing", "DisplayListBuilding"]`. To enable all metrics, you may use `ChromeUtils.enableAllPerfStatsFeatures()`.

## Accessing results

Results can be accessed with `ChromeUtils.collectPerfStats()`.
The Browsertime test framework will sum results across processes and report them in its output.
Browsertime enables collection with its `firefox.perfStats` option.
