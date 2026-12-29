/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

pub mod errors;
pub mod messages;

mod appinfo;
mod ipc_connector;
mod ipc_queue;

pub mod crash_annotations {
    include!(concat!(env!("OUT_DIR"), "/crash_annotations.rs"));
}

use mozannotation_server::CAnnotation;

// Matches the same type in mozglue/misc/ProcessType.h
pub type GeckoChildId = i32;
pub type Pid = nix::libc::pid_t;

pub use crate::appinfo::ApplicationInfo;
pub use crate::ipc_connector::{
    AncillaryData, IPCConnector, IPCConnectorKey, IPCEvent, RawIPCConnector,
};
pub use crate::ipc_queue::IPCQueue;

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

/// Linux auxiliary vector entries shared by the helper and the minidump writer.
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DirectAuxvDumpInfo {
    pub program_header_count: usize,
    pub program_header_address: usize,
    pub linux_gate_address: usize,
    pub entry_address: usize,
}

/// Payload that can be passed through the minidump writer to the finalizing callback.
/// It will typically be weaved through FFIs via opaque pointers.
#[derive(Default)]
pub struct ExtraCrashData {
    pub error: Option<std::ffi::CString>,
    pub annotations: Vec<CAnnotation>,
}
