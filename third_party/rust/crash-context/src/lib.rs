//! This crate exposes a platform specific [`CrashContext`] which contains the
//! details for a crash (signal, exception, etc). This crate is fairly minimal
//! since the intended use case is to more easily share these crash details
//! between different crates without requiring lots of dependencies, and is
//! currently only really made for the purposes of the crates in this repo, and
//! [minidump-writer](https://github.com/rust-minidump/minidump-writer).
//!
//! ## Linux
//!
//! This crate also contains a portable implementation of [`getcontext`](
//! https://man7.org/linux/man-pages/man3/getcontext.3.html), as not all libc
//! implementations (notably `musl`) implement it as it has been deprecated from
//! POSIX.
//!
// crate-specific exceptions:
#![allow(unsafe_code, nonstandard_style)]

mod linux;
pub use linux::*;
