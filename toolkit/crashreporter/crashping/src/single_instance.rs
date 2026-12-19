/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! The Glean DB can only be accessed by one process at a time, so this module offers a simple way
//! to negotiate this (allowing other processes to wait).
//!
//! TODO: Use std file locking when the MSRV is >=1.89.

use std::{
    ffi::c_int,
    fs::{File, OpenOptions},
    io::{Error, Result, Write},
    os::fd::AsRawFd,
    path::Path,
    process,
};

pub struct SingleInstance {
    lockfile: File,
}

impl SingleInstance {
    pub fn acquire(path: &Path) -> Result<Self> {
        let mut lockfile = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .open(path)?;

        lock(&lockfile)?;
        write!(&mut lockfile, "{}", process::id())?;
        Ok(SingleInstance { lockfile })
    }

    pub fn retain_until_application_exit(self) {
        std::mem::forget(self);
    }
}

impl Drop for SingleInstance {
    fn drop(&mut self) {
        // Don't attempt to delete the file, as there are races that can't be avoided if we do.
        let _ = self.lockfile.set_len(0);
        if let Err(e) = unlock(&self.lockfile) {
            log::error!("failed to unlock lockfile: {e}");
        }
    }
}

const LOCK_EX: c_int = 2;
const LOCK_UN: c_int = 8;

extern "C" {
    fn flock(fd: c_int, operation: c_int) -> c_int;
}

fn lock(file: &File) -> Result<()> {
    let result = unsafe { flock(file.as_raw_fd(), LOCK_EX) };
    (result == 0).then_some(()).ok_or_else(Error::last_os_error)
}

fn unlock(file: &File) -> Result<()> {
    let result = unsafe { flock(file.as_raw_fd(), LOCK_UN) };
    (result == 0).then_some(()).ok_or_else(Error::last_os_error)
}
