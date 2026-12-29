/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

extern crate rust_minidump_writer_linux;

mod breakpad_crash_generator;
mod crash_generation;
mod ipc_server;
mod logging;
mod phc;
mod platform;

use crash_helper_common::{ApplicationInfo, IPCConnector, RawIPCConnector};
use std::{
    ffi::{c_char, CStr, OsStr},
    os::fd::{FromRawFd, OwnedFd, RawFd},
    os::unix::ffi::OsStrExt,
};

use crash_generation::initialize_static_annotations;
use ipc_server::{IPCServer, IPCServerState};

/// Runs the crash generator process logic, this includes the IPC used by
/// processes to signal that they crashed, the IPC used to retrieve crash
/// reports from the crash helper process and the logic used to generate the
/// actual minidumps. This function will return when the main process has
/// disconnected from the crash helper.
///
/// # Safety
///
/// `minidump_path` and `build_id` must point to valid nul-terminated C strings.
/// The helper takes ownership of two distinct inherited socket descriptors.
#[no_mangle]
pub unsafe extern "C" fn crash_generator_logic(
    breakpad_fd: RawFd,
    ipc_fd: RawFd,
    minidump_path: *const c_char,
    build_id: *const c_char,
) -> i32 {
    // SAFETY: We have not spawned any other threads at this point.
    unsafe {
        platform::daemonize();
    }

    logging::init();

    let breakpad_socket = unsafe { OwnedFd::from_raw_fd(breakpad_fd) };
    let connector = unsafe { IPCConnector::from_raw_connector(RawIPCConnector { socket: ipc_fd }) };
    let connector = match connector {
        Ok(connector) => connector,
        Err(error) => {
            log::error!("Could not initialize IPC socket: {error}");
            return -1;
        }
    };
    let minidump_path = OsStr::from_bytes(unsafe { CStr::from_ptr(minidump_path) }.to_bytes());
    let Ok(build_id) = unsafe { CStr::from_ptr(build_id) }.to_str() else {
        log::error!("Build ID is not valid UTF-8");
        return -1;
    };
    initialize_static_annotations(&ApplicationInfo::new(build_id.to_owned()));
    let ipc_server = IPCServer::new(connector, breakpad_socket, minidump_path.to_owned());
    match ipc_server {
        Ok(ipc_server) => main_loop(ipc_server),
        Err(e) => {
            log::error!("Could not create the IPC server (error: {e:?})");
            -1
        }
    }
}

fn main_loop(mut ipc_server: IPCServer) -> i32 {
    loop {
        match ipc_server.run() {
            Ok(_result @ IPCServerState::ClientDisconnected) => {
                return 0;
            }
            Err(error) => {
                log::error!("The crashhelper encountered an error, exiting (error: {error})");
                return -1;
            }
            _ => {} // Go on
        }
    }
}
