/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use crash_helper_common::ignore_eintr;
use nix::{
    libc::_exit,
    unistd::{fork, setsid, write, ForkResult},
};
use std::{io::stdout, os::fd::AsFd};

// The client waits for the spawned process to exit and reads the helper's
// PID from the pipe. Fork here so the helper can outlive Firefox.
//
// # Safety
//
// This calls fork() which can only be done safely in a non-multi-threaded
// environment. This is something that the caller must guarantee. If we have
// spawned any other threads before calling this function then things might
// break in unexpected ways.
pub(crate) unsafe fn daemonize() {
    // Create a new process group and a new session, this guarantees
    // that the crash helper process will be disconnected from the
    // signals of Firefox main process' controlling terminal. Killing
    // Firefox via the terminal shouldn't kill the crash helper which
    // has its own lifecycle management.
    //
    // We don't check for errors as there's nothing we can do to
    // handle one in this context.
    let _ = setsid();

    match fork() {
        Ok(ForkResult::Child) => {}
        Ok(ForkResult::Parent { child }) => {
            let bytes = child.as_raw().to_ne_bytes();
            let written = ignore_eintr!(write(stdout().as_fd(), &bytes));
            _exit(if written == Ok(bytes.len()) { 0 } else { 1 });
        }
        Err(_) => _exit(1),
    }
}
