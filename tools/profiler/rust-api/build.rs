/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

//! Build script for the Gecko Profiler bindings.
//!
//! This file is executed by cargo when this crate is built. It generates the
//! `$OUT_DIR/bindings.rs` file which is then included by `src/gecko_bindings/mod.rs`.

use bindgen::{Builder, CodegenConfig};
use mozbuild::config::{BINDGEN_SYSTEM_FLAGS, NSPR_CFLAGS};
use std::env;
use std::path::PathBuf;

fn main() {
    println!("cargo:rerun-if-changed=build.rs");

    let include = mozbuild::TOPOBJDIR.join("dist/include");
    let nspr = include.join("nspr");
    let header = |name: &str| {
        let path = include.join(name);
        println!("cargo:rerun-if-changed={}", path.display());
        path.into_os_string().into_string().unwrap()
    };

    let bindings = Builder::default()
        .enable_cxx_namespaces()
        .with_codegen_config(CodegenConfig::TYPES | CodegenConfig::VARS | CodegenConfig::FUNCTIONS)
        .disable_untagged_union()
        .size_t_is_usize(true)
        .clang_arg("-I")
        .clang_arg(include.to_str().unwrap())
        .clang_arg("-I")
        .clang_arg(nspr.to_str().unwrap())
        .clang_arg("-include")
        .clang_arg(header("mozilla-config.h"))
        .clang_args(BINDGEN_SYSTEM_FLAGS)
        .clang_args(&NSPR_CFLAGS)
        .header(header("GeckoProfiler.h"))
        .header(header("ProfilerBindings.h"))
        .allowlist_function("gecko_profiler_.*")
        .allowlist_var("mozilla::profiler::detail::RacyFeatures::sActiveAndFeatures")
        .allowlist_type("mozilla::profiler::detail::RacyFeatures")
        .rustified_enum("mozilla::StackCaptureOptions")
        .rustified_enum("mozilla::MarkerSchema_Location")
        .rustified_enum("mozilla::MarkerSchema_Format")
        .rustified_enum("mozilla::MarkerSchema_PayloadFlags")
        // Converting std::string to an opaque type makes some platforms build
        // successfully. Otherwise, it fails to build because MarkerSchema has
        // some std::strings as its fields.
        .opaque_type("std::string")
        .opaque_type("std::unique_ptr")
        .opaque_type("mozilla::Maybe")
        .opaque_type("mozilla::MallocAllocPolicy")
        .opaque_type("mozilla::Variant")
        .opaque_type("mozilla::baseprofiler::UniqueJSONStrings")
        // std::vector needs to be converted to an opaque type because, if it's
        // not an opaque type, bindgen can't find its size properly and
        // MarkerSchema's total size reduces. That causes a heap buffer overflow.
        .opaque_type("std::vector.*")
        .raw_line("pub use self::root::*;")
        // Tell cargo to invalidate the built crate whenever any of the
        // included header files changed.
        .parse_callbacks(Box::new(bindgen::CargoCallbacks::new()))
        .generate()
        .expect("Unable to generate profiler bindings");

    let out_dir = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    bindings
        .write_to_file(out_dir.join("bindings.rs"))
        .expect("Unable to write profiler bindings");
}
