# Benchmarking

## Debug Builds

Use an optimized build for benchmarks. Debug checks (`--enable-debug`)
and disabling optimization (`--disable-optimize`) can both affect timing.

## Rust optimization level

Optimized builds default to Rust optimization level 2. Disabling
optimization sets the default to 0. If you override `RUSTC_OPT_LEVEL` in
your [mozconfig], use the same value for both builds you compare.

## Profile Guided Optimization (PGO)

[Profile Guided
Optimization](/build/buildsystem/pgo.md#profile-guided-optimization) can affect runtime performance and build time. To enable it, add the
following to your [mozconfig]:

```
ac_add_options MOZ_PGO=1
```

## Diagnostics and graphics

Use the same build options and browser settings for both runs. Debug
checks and profiling tools can change the cost of the code you measure.
Keep hardware acceleration enabled when measuring the normal rendering
path. To isolate a graphics issue, repeat the workload with acceleration
disabled and record which configuration produced each profile.

## Timer precision

Firefox limits the precision of clocks exposed to web content. When
measuring short operations, time a batch of iterations and divide the
elapsed time by the number of iterations. Keep the timer precision and
fingerprinting protection settings the same across runs.

## Profiling tools

Use the Gecko Profiler to locate expensive work. For instruction-level
analysis on Linux, use [perf](perf.md) or Intel VTune. For generated
JavaScript code, see [JIT profiling with samply](jit_profiling_with_samply.md).

[mozconfig]: /setup/configuring_build_options.md#using-a-mozconfig-configuration-file
