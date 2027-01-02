# Threading

Calls from JavaScript start on the main thread. Choose the dispatch mode
in `toolkit/components/uniffi-bindgen-gecko-js/config.toml` based on
whether the Rust operation can block.

## Sync calls

Sync calls are supported as long as they are non-blocking.
This requirement means that these calls are somewhat rare, but there are use-cases for them.
Here are some examples:

* **Interrupt/shutdown functions**
  These execute quickly and we typically want to run them immediately rather than schedule them in a task queue.
* **Builder object methods**
  These are non-blocking and it's usually more ergonomic to keep these non-async.
* **Non-blocking components**
  For example, `FilterAdultComponent.contains` checks a base domain in memory.

## Wrapped-async calls

Use `AsyncWrapped` for blocking synchronous Rust functions, methods and
constructors. The generated C++ dispatches the call to a worker thread
and returns a promise to JavaScript.

## Async calls

A Rust future must yield while waiting for I/O. Marking a function
`async` does not move blocking work off the main thread.

## Can synchronous calls lock Mutexes?

Check every holder of the lock. A synchronous call can block the main
thread if a worker holds the same mutex during I/O. Keep critical sections
short and release the lock before awaiting work or calling JavaScript,
which can reenter the component.

## Callback interface methods

The callback runs in JavaScript on the main thread. Choose the mode
according to where Rust invokes it and whether Rust needs the result.

- `Sync` requires the Rust caller to be on the main thread. It can return
  a value or report a declared error immediately. A worker running an
  `AsyncWrapped` method cannot invoke this kind of callback directly.
- `FireAndForget` schedules a notification on the main thread. Use it
  for a synchronous callback interface method that needs no result or
  error in Rust, such as `EventSink.on_event`.
- For a Rust async callback, await the JavaScript result. The generated
  bridge schedules the call on the main thread and completes the Rust
  future when the promise settles.

See [JavaScript callback interfaces](../uniffi-bindgen-gecko-js-dev-guide/js-callback-interfaces.md)
for dispatch and handle lifetimes.
