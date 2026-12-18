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

use crash_helper_common::{
    ApplicationInfo, BreakpadChar, BreakpadData, BreakpadRawData, BreakpadString, IPCConnector, Pid,
};
use std::ffi::OsString;

use crash_generation::{finalize_breakpad_minidump, initialize_static_annotations};
use ipc_server::{IPCServer, IPCServerState};

/// Runs the crash generator process logic, this includes the IPC used by
/// processes to signal that they crashed, the IPC used to retrieve crash
/// reports from the crash helper process and the logic used to generate the
/// actual minidumps. This function will return when the main process has
/// disconnected from the crash helper.
///
/// # Safety
///
/// `minidump_path`, `build_id` and `pipe` must point to valid nul-terminated
/// C strings. `breakpad_data` must be a valid Breakpad file descriptor.
#[no_mangle]
pub unsafe extern "C" fn crash_generator_logic(
    client_pid: Pid,
    breakpad_data: BreakpadRawData,
    minidump_path: *const BreakpadChar,
    build_id: *const BreakpadChar,
    pipe: *const BreakpadChar,
) -> i32 {
    // SAFETY: We have not spawned any other threads at this point.
    unsafe {
        platform::daemonize();
    }

    logging::init();

    let breakpad_data = BreakpadData::new(breakpad_data);
    let minidump_path = unsafe { <OsString as BreakpadString>::from_ptr(minidump_path) };
    let build_id = unsafe { <OsString as BreakpadString>::from_ptr(build_id) };
    let build_id =
        unwrap_option_with_message(build_id.to_str(), "BuildID is not a valid UTF-8 string")
            .to_string();
    initialize_static_annotations(&ApplicationInfo::new(build_id));
    let pipe = unsafe { <OsString as BreakpadString>::from_ptr(pipe) };
    let connector = IPCConnector::deserialize(&pipe);
    let connector = match connector {
        Err(e) => {
            log::error!("Could not deserialize connector: {e:?}");
            return -1;
        }
        Ok(connector) => connector,
    };

    let ipc_server = IPCServer::new(client_pid, connector, breakpad_data, minidump_path);

    match ipc_server {
        Ok(ipc_server) => main_loop(ipc_server),
        Err(e) => {
            log::error!("Could not create the IPC server (error: {e:?})");
            panic!("Could not create the IPC server (error: {e:?})");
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

fn unwrap_option_with_message<T>(res: Option<T>, error_string: &str) -> T {
    match res {
        Some(value) => value,
        None => {
            log::error!("{error_string}");
            panic!("{}", error_string);
        }
    }
}
