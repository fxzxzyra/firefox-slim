#![warn(rust_2018_idioms)]
#![cfg(all(feature = "full", not(miri)))] // Wasi/Miri cannot run system commands

use tokio::process::Command;

#[tokio::test]
async fn kill_after_wait() {
    let mut cmd;

    {
        cmd = Command::new("sh");
        cmd.arg("-c");
    }

    let mut child = cmd.arg("exit 2").spawn().unwrap();

    child.start_kill().unwrap();

    child.wait().await.unwrap();

    // Kill after `wait` is fine.
    child.start_kill().unwrap();
    child.kill().await.unwrap();
}
