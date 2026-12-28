# Logging

Use the macros in `tracing_support` to emit events, for example `tracing_support::info!`.
The browser registers a console sink at idle startup and removes it before profile shutdown.

## Filtering the browser console

Set `toolkit.rust-components.logging.crates` in `about:config`. Changes take effect without a restart.
An empty value forwards errors from all targets.

Use a comma-separated list of filters. A message appears once if it matches any filter.

* A level applies to every target. From least to most verbose, the levels are `error`, `warn`, `info`, `debug` and `trace`.
* A target such as `search` enables debug logging for that crate, including its submodules.
* A target with a level such as `search:info` forwards messages at that level or higher severity.

For example, `warn,search:debug` shows warnings and errors from all crates and adds info and debug messages from `search`.
With only `search:debug`, messages from other crates stay hidden.
