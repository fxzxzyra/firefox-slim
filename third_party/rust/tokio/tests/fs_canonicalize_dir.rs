#![warn(rust_2018_idioms)]
#![cfg(feature = "full")] // WASI does not support all fs operations

use tokio::fs;

#[tokio::test]

async fn canonicalize_root_dir_unix() {
    assert_eq!(fs::canonicalize("/.").await.unwrap().to_str().unwrap(), "/");
}
