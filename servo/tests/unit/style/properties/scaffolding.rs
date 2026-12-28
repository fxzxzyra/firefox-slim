/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use serde_json::Value;
use std::env;
use std::fs::File;
use std::path::Path;
use std::process::Command;

#[test]
fn properties_list_json() {
    let script = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../components/style/properties/build.py");
    // The generator also writes documentation four levels above OUT_DIR.
    let target = tempfile::tempdir().unwrap();
    let out = target.path().join("debug/build/style/out");
    let python = env::var_os("PYTHON3").unwrap_or_else(|| "python3".into());
    let status = Command::new(python)
        .env("OUT_DIR", &out)
        .arg(script)
        .arg("servo")
        .status()
        .unwrap();
    assert!(status.success(), "{:?}", status);

    let json = File::open(target.path().join("doc/stylo/css-properties.json")).unwrap();
    let properties: Value = serde_json::from_reader(json).unwrap();
    let longhands = properties["longhands"].as_object().unwrap();
    let shorthands = properties["shorthands"].as_object().unwrap();
    assert!(longhands.len() + shorthands.len() > 100);
    assert!(shorthands.contains_key("margin"));
    assert!(longhands.contains_key("margin-top"));
}
