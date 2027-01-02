# Rust/C++ interop

This document describes how to use FFI in Firefox to get Rust code and C++ code to interoperate.

## Transferable types

Generally speaking, the more complicated is the data you want to transfer, the
harder it'll be to transfer across the FFI boundary.

Booleans, integers, and pointers cause little trouble.

- C++ `bool` matches Rust `bool`
- C++ `uint8_t` matches Rust `u8`, `int32_t` matches Rust `i32`, etc.
- C++ `const T*` matches Rust `*const T`, `T*` matches Rust `*mut T`.

Lists are handled by C++ `nsTArray` and Rust `ThinVec`.

For strings, it is best to use the `nsstring` helper crate. Using a raw pointer
plus length is also possible for strings, but more error-prone.

If you need a hashmap, you'll likely want to decompose it into two lists (keys
and values) and transfer them separately.

Other types can be handled with tools that generate bindings, as the following
sections describe.

## Heap allocation

C++ and Rust code in Firefox all use the same heap allocator, so C++
`malloc`, `free`, and friends interoperate with Rust's `std::alloc`
functions: raw memory allocated on the heap by Rust can be freed by
C++ and vice versa. For example, memory allocated by a Rust `Vec`
could be freed in C++ by passing it to `std::free`. This is arranged
via a global variable with the Rust `#[global_allocator]` attribute in
the `mozglue-static` crate.

## Accessing C++ code and data from Rust

To call a C++ function from Rust requires adding a function declaration to Rust.
For example, for this C++ function:

```
extern "C" {
bool UniquelyNamedFunction(const nsCString* aInput, nsCString* aRetVal) {
  return true;
}
}
```

add this declaration to the Rust code:

```rust
extern "C" {
    pub fn UniquelyNamedFunction(input: &nsCString, ret_val: &mut nsCString) -> bool;
}
```

Rust code can now call `UniquelyNamedFunction()` within an `unsafe` block. Note
that if the declarations do not match (e.g. because the C++ function signature
changes without the Rust declaration being updated) crashes are likely. (Hence
the `unsafe` block.)

Because of this unsafety, for non-trivial interfaces (in particular when C++
structs and classes must be accessed from Rust code) it's common to use
[rust-bindgen](https://github.com/rust-lang/rust-bindgen), which generates Rust
bindings. See the
[rust-bindgen documentation](https://rust-lang.github.io/rust-bindgen/).

## Accessing Rust code and data from C++

A common option for accessing Rust code and data from C++ is to use
[cbindgen](https://github.com/mozilla/cbindgen), which generates C++ header
files for Rust crates that expose a public C API. cbindgen is a very powerful
tool, and this section only covers some basic uses of it.

### Basics

The `unic-langid-ffi` crate in `intl/locale/rust` exposes a function
that canonicalizes a language tag in place. Its Rust signature is:

```rust
#[no_mangle]
pub extern "C" fn unic_langid_canonicalize(name: &mut nsACString) -> bool
```

The crate's `cbindgen.toml` selects C++ and the `mozilla::intl::ffi`
namespace. Since the language identifier stays in Rust, cbindgen only
needs the wrapper crate as an input. In `intl/locale/moz.build`:

```python
if CONFIG["COMPILE_ENVIRONMENT"]:
    CbindgenHeader(
        "unic_langid_ffi_generated.h", inputs=["/intl/locale/rust/unic-langid-ffi"]
    )

    EXPORTS.mozilla.intl += [
        "!unic_langid_ffi_generated.h",
    ]
```

This tells the build system to run cbindgen on
`intl/locale/rust/unic-langid-ffi` to generate `unic_langid_ffi_generated.h`,
which will be placed in `$OBJDIR/dist/include/mozilla/intl/`.

Include the public wrapper from C++. It provides the string and array
types used by the generated declarations. The generated header rejects
direct inclusion.

```cpp
#include "mozilla/intl/MozLocaleBindings.h"

bool CanonicalizeLanguageId(nsACString& aLocale) {
  return mozilla::intl::ffi::unic_langid_canonicalize(&aLocale);
}
```

The caller owns the string. On invalid input, the function writes `und`
and returns `false`. In Gecko, use
`LocaleService::CanonicalizeLanguageId` to perform this operation.

### Complex types

For an example of passing an enum across the boundary, see
`intl/locale/rust/fluent-langneg-ffi`. The Rust wrapper accepts a
`#[repr(C)]` negotiation strategy and converts it to the library's
internal type. The generated C++ declaration uses
`mozilla::intl::ffi::NegotiationStrategy`.

For an example using cbindgen to expose much more complex Rust types to C++,
see [this blog post].

[this blog post]: https://crisal.io/words/2020/02/28/C++-rust-ffi-patterns-1-complex-data-structures.html

### Instances

When Rust transfers ownership of an object to C++, pair the constructor
with a Rust function that releases the object. For example,
`intl/l10n/FluentBundle.cpp` takes ownership of the result of
`fluent_bundle_new` or `fluent_bundle_new_single` in a
`UniquePtr<ffi::FluentBundleRc>`. The deleter in
`intl/l10n/FluentBindings.h` calls `fluent_bundle_destroy` when the
owner releases the bundle.

## Other examples

For a detailed explanation of an interface in Firefox that doesn't use cbindgen
or rust-bindgen, see [this blog post](https://hsivonen.fi/modern-cpp-in-rust/).
