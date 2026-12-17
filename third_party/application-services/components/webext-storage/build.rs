/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use std::{env, fs};

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=src/webext-storage.udl.in");

    let mut udl = String::new();
    let mut in_sync_block = false;
    for line in include_str!("src/webext-storage.udl.in").lines() {
        match line {
            "#ifdef SYNC" => {
                assert!(!in_sync_block, "Nested sync block in UDL");
                in_sync_block = true;
            }
            "#endif" => {
                assert!(in_sync_block, "Unmatched sync block in UDL");
                in_sync_block = false;
            }
            _ if !in_sync_block || cfg!(feature = "sync") => {
                udl.push_str(line);
                udl.push('\n');
            }
            _ => {}
        }
    }
    assert!(!in_sync_block, "Unclosed sync block in UDL");

    let path = format!("{}/webext-storage.udl", env::var("OUT_DIR").unwrap());
    fs::write(&path, udl).unwrap();
    uniffi::generate_scaffolding_for_crate(path.as_str(), "webext_storage").unwrap();
}
