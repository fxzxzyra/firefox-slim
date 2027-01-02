# JavaScript Callback Interfaces

## Background

* [UniFFI general documentation](https://mozilla.github.io/uniffi-rs/latest/internals/foreign_calls.html)
* [Threading concerns](../developing-rust-components/threading.md)
* [Lifting and Lowering](./lifting-and-lowering.md)

## JavaScript layer

Each generated callback interface registers a `UniFFICallbackHandler`
with `UniFFIScaffolding.registerCallbackHandler()`. The interface ID
selects the handler, the object handle identifies the JavaScript
implementation, and the method index selects a method on that object.

The handler lifts the arguments before calling the implementation.
`callSync()` returns a `UniFFIScaffoldingCallResult` immediately.
`callAsync()` returns a promise for the same result type. Both lower
the return value or a declared error into the result.

## C++ layer

Rust calls functions in a generated vtable. The generator uses the
callback signature and the component's `async_wrappers` settings in
`toolkit/components/uniffi-bindgen-gecko-js/config.toml` to choose
the dispatch path:

- A `Sync` method asserts that the caller is on the main thread, invokes
  `callSync()` and passes the result and status back to Rust. The
  `TestCallbackInterface` fixture exercises both record returns and
  declared errors.
- A `FireAndForget` method schedules `callAsync()` on the main thread
  and discards the promise. Rust does not wait for the notification.
- An async method schedules `callAsync()` on the main thread and
  attaches a `PromiseNativeHandler` to the promise. The handler calls
  the [UniFFI completion function](https://mozilla.github.io/uniffi-rs/latest/internals/async-ffi.html#completing-async-methods-with-complete_func)
  with the result or reports an unexpected error on rejection.

## Freeing Callback Interface Objects

A method call borrows the JavaScript object. When Rust releases its last
reference, the bridge schedules `destroy()` on the main thread. This
removes the map entry and frees the handle. When a handle is returned
to JavaScript instead, `takeCallbackObj()` releases the reference and
destroys the entry if the count reaches zero.

A synchronous result can therefore be available before the handler
has processed the final release.
