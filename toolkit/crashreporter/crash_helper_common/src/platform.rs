/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

pub use linux::{PlatformError, ProcessHandle, RawProcessHandle, RawThreadHandle, ThreadHandle};

pub(crate) use linux::PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN;

pub(crate) mod linux;

#[macro_export]
macro_rules! ignore_eintr {
    ($c:expr) => {
        loop {
            match $c {
                Err(nix::errno::Errno::EINTR) => continue,
                res => break res,
            }
        }
    };
}

pub trait AsRawProcessHandle {
    fn as_raw_handle(&self) -> RawProcessHandle;
}

pub trait FromRawProcessHandle {
    fn from_raw_handle(handle: RawProcessHandle) -> ProcessHandle;
}

pub trait AsRawThreadHandle {
    fn as_raw_handle(&self) -> RawThreadHandle;
}

pub trait FromRawThreadHandle {
    /// # Safety
    ///
    /// The user must ensure that `RawThreadHandle` is a valid handle to a
    /// thread for the underlying platform.
    unsafe fn from_raw_handle(handle: RawThreadHandle) -> ThreadHandle;
}
