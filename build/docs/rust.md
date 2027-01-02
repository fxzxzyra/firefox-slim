(rust)=

# Including Rust Code in Firefox

This page explains how to add, build, link, and vendor Rust crates.

The [code documentation](/writing-rust-code/index.md) explains how to write and
work with Rust code in Firefox. The
[test documentation](/testing-rust-code/index.md) explains how to test and debug
Rust code in Firefox.

## Linking Rust crates into libxul

Rust crates that you want to link into libxul should be listed in the
`dependencies` section of
{searchfox}`toolkit/library/rust/shared/Cargo.toml`.
You must also add an `extern crate` reference to
{searchfox}`toolkit/library/rust/shared/lib.rs`.
This ensures that the Rust code will be linked properly into libxul as well
as the copy of libxul used for gtests. (Even though Rust 2018 mostly doesn't
require `extern crate` declarations, these ones are necessary because the
gkrust setup is non-typical.)

The root {searchfox}`Cargo.toml` defines the workspace. Its `members`
list includes top-level build and test targets. In-tree path dependencies
can also become members automatically. Check the workspace's `exclude`
list before adding a crate. Excluding a crate from membership does not
prevent another crate from depending on it.

Workspace members share the root `Cargo.lock`. After changing dependencies,
update the lockfile and review the resulting dependency graph. Once all
sources are available locally, verify the lockfile from the source root:

```sh
cargo --config .cargo/config.toml.in metadata --locked --offline --format-version 1 --all-features
```

The `gkrust` crate in `toolkit/library/rust` depends on `gkrust-shared`.
Cargo builds `gkrust` as a static library (`libgkrust.a`) for linking
into libxul. Use an explicit FFI boundary for functions called from C++.
See [Rust/C++ interop](/writing-rust-code/cpp-interop.md).

## Linking Rust crates into something else

To link Rust code into libraries other than libxul, create a directory with a
`Cargo.toml` file for your crate, and a `moz.build` file that contains:

```python
RustLibrary("crate_name")
```

where `crate_name` matches the name from the `[package]` section of your
`Cargo.toml`. You can then add `USE_LIBS += ['crate_name']` to the `moz.build` file
that defines the binary as you would with any other library in the tree.

:::{important}
You cannot link a Rust crate into an intermediate library that will be
eventually linked into libxul. The build system enforces that only a single
`RustLibrary` may be linked into a binary. If you need to do this, you
will have to add a `RustLibrary` to link to any standalone binaries that
link the intermediate library, and also add the Rust crate to the libxul
dependencies as in [Linking Rust crates into libxul](#linking-rust-crates-into-libxul).
:::

## Conditional compilation

Edit {searchfox}`toolkit/library/rust/gkrust-features.mozbuild`
to expose build flags as Cargo features.

## Standalone Rust programs

It is also possible to build standalone Rust programs. First, put the Rust
program (including the `Cargo.toml` file and the `src` directory) in its
own directory, and add an empty `moz.build` file to the same directory.

Then, if the standalone Rust program must run on the compile target (e.g.
because it's shipped with Firefox) then add this rule to the `moz.build`
file:

```python
RustProgram("prog_name")
```

Use the executable name from `Cargo.toml`. For a build tool that runs
on the host, use `HostRustProgram("prog_name")` instead. Include the new
directory in the parent build file so the build visits it.

## Where should I put my crate?

If your crate's canonical home is mozilla-central, you can put it next to the
related code in the appropriate directory.

If your crate is mirrored into mozilla-central from another repository, and
will not be actively developed in mozilla-central, you can simply list it
as a `crates.io`-style dependency with a version number, and let it be
vendored into the `third_party/rust` directory.

If your crate is mirrored into mozilla-central from another repository, but
will be actively developed in both locations, you should send mail to the
dev-builds mailing list to start a discussion on how to meet your needs.

## Third-party crate dependencies

Third-party dependencies for in-tree Rust crates are *vendored* into the
`third_party/rust` directory of mozilla-central. This means that a copy of
each third-party crate's code is committed into mozilla-central. As a result,
building Firefox does not involve downloading any third-party crates.

If you add a dependency on a new crate you must run `mach vendor rust` to
vendor the dependencies into that directory.

When it comes to checking the suitability of third-party code for inclusion
into mozilla-central, keep the following in mind.

- `mach vendor rust` will check that the licenses of all crates are suitable.
- `mach vendor rust` will run `cargo vet` to ensure that the crates have been audited. If not,
  you will have to audit them using `mach cargo vet` to check that the code looks reasonable
  (especially unsafe code) and that there are reasonable tests. All vendored crates must be audited.
- Third-party crate tests aren't run, which means that large test fixtures will
  bloat mozilla-central. Consider working with upstream to mark those test
  fixtures with `[package] exclude = ...` as described
  [here](https://doc.rust-lang.org/cargo/reference/manifest.html#the-exclude-and-include-fields).
- If you specify a dependency on a branch, pin it to a specific revision,
  otherwise other people will get unexpected changes when they run `./mach
  vendor rust` any time the branch gets updated. See [bug 1612619](https://bugzil.la/1612619) for a case where such a problem was fixed.
- Other than that, there is no formal sign-off procedure, but one may be added
  in the future.

Note that all dependencies will be vendored, even ones that aren't used due to
disabled features. It's possible that multiple versions of a crate will end up
vendored into mozilla-central.

## Patching third-party crates

Keep imported sources intact. Prefer changes in the calling crate or
the Firefox build integration. If a dependency itself needs a fix,
develop it in a separate checkout and work with the upstream project.
For an example, see {searchfox}`media/mp4parse-rust/README.md`.
