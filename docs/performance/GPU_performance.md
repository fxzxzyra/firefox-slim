# GPU Performance

GPU commands run asynchronously. The time spent submitting a frame on
the CPU can be much shorter than the time the GPU needs to render it.

Start with a [Firefox profile](reporting_a_performance_problem.md) and
identify a slow frame. Check whether the renderer is preparing work or
waiting for the GPU. Compare captures at the same window size and display
scale, since both affect the number of pixels rendered.

For OpenGL workloads, [apitrace](https://github.com/apitrace/apitrace)
can capture API calls for replay. Inspect the draw calls and texture
uploads for the frame in question. Use the original run for timing,
since tracing and replay can change the workload.
