/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use anyhow::{bail, Result};
use crash_helper_common::{
    ignore_eintr, messages::ProcessRendezVous, DirectAuxvDumpInfo, GeckoChildId, IPCChannel,
    IPCConnector, Pid,
};
use nix::{
    fcntl::OFlag,
    libc::{self, prctl, PR_SET_PTRACER, STDOUT_FILENO},
    spawn::{posix_spawn, PosixSpawnAttr, PosixSpawnFileActions},
    sys::wait::{waitpid, WaitStatus},
    unistd::{self, pipe2},
};
use std::{
    env,
    ffi::{c_char, CStr, CString},
    os::{
        fd::{AsFd, AsRawFd, RawFd},
        unix::ffi::OsStringExt,
    },
    process,
};

use crate::CrashHelperClient;

impl CrashHelperClient {
    pub(crate) fn prepare_for_minidump(
        crash_helper_pid: Option<Pid>,
        id: GeckoChildId,
    ) -> ProcessRendezVous {
        let dumpable = if let Some(crash_helper_pid) = crash_helper_pid {
            // SAFETY: Calling `prctl()` is always safe.
            unsafe { prctl(PR_SET_PTRACER, crash_helper_pid) >= 0 }
        } else {
            false
        };

        ProcessRendezVous {
            dumpable,
            child_pid: process::id() as Pid,
            // SAFETY: getauxval reads these entries from the calling process.
            auxv: unsafe {
                DirectAuxvDumpInfo {
                    program_header_count: libc::getauxval(libc::AT_PHNUM) as usize,
                    program_header_address: libc::getauxval(libc::AT_PHDR) as usize,
                    linux_gate_address: libc::getauxval(libc::AT_SYSINFO_EHDR) as usize,
                    entry_address: libc::getauxval(libc::AT_ENTRY) as usize,
                }
            },
            id,
        }
    }

    pub(crate) fn new(
        program: *const c_char,
        breakpad_fd: RawFd,
        minidump_path: *const c_char,
        build_id: *const c_char,
    ) -> Result<CrashHelperClient> {
        let channel = IPCChannel::new()?;
        let (server_endpoint, client_endpoint) = channel.deconstruct();
        // SAFETY: `program` is guaranteed to point to a valid nul-terminated
        // string by the caller.
        let program = unsafe { CStr::from_ptr(program) };
        // SAFETY: `minidump_path` is guaranteed to point to a valid
        // nul-terminated string by the caller.
        let minidump_path = unsafe { CStr::from_ptr(minidump_path) };
        // SAFETY: `build_id` is guaranteed to point to a valid nul-terminated
        // string by the caller.
        let build_id = unsafe { CStr::from_ptr(build_id) };

        let pid = CrashHelperClient::spawn_crash_helper(
            program,
            breakpad_fd,
            minidump_path,
            server_endpoint,
            build_id,
        )?;

        let rendezvous = Self::prepare_for_minidump(Some(pid), /* id */ 0);
        client_endpoint.send_message(rendezvous)?;

        Ok(CrashHelperClient {
            connector: client_endpoint,
            pid,
        })
    }

    fn spawn_crash_helper(
        program: &CStr,
        breakpad_fd: RawFd,
        minidump_path: &CStr,
        server_endpoint: IPCConnector,
        build_id: &CStr,
    ) -> Result<Pid> {
        let breakpad_arg = CString::new(breakpad_fd.to_string())?;
        let endpoint_arg = CString::new(server_endpoint.as_raw_ref().as_raw_fd().to_string())?;
        let (parent_endpoint, child_endpoint) = pipe2(OFlag::O_CLOEXEC | OFlag::O_NONBLOCK)?;

        let mut file_actions = PosixSpawnFileActions::init()?;
        file_actions.add_close(parent_endpoint.as_raw_fd())?;
        file_actions.add_dup2(child_endpoint.as_raw_fd(), STDOUT_FILENO)?;
        let attr = PosixSpawnAttr::init()?;

        let env: Vec<CString> = env::vars_os()
            .map(|(key, value)| {
                let mut s = key;
                s.push("=");
                s.push(value);
                s
            })
            .filter_map(|string| CString::new(string.into_vec()).ok())
            .collect();

        let pid = posix_spawn(
            program,
            &file_actions,
            &attr,
            &[
                program,
                &breakpad_arg,
                &endpoint_arg,
                minidump_path,
                build_id,
            ],
            env.as_slice(),
        )?;

        drop(child_endpoint);
        drop(server_endpoint);

        // The launcher writes one PID (well below PIPE_BUF) before exiting.
        // Reap it even if it failed before writing anything.
        let status = ignore_eintr!(waitpid(pid, None))?;
        if !matches!(status, WaitStatus::Exited(_, 0)) {
            bail!("Crash helper launcher failed: {status:?}");
        }

        let mut bytes = [0; size_of::<Pid>()];
        if ignore_eintr!(unistd::read(parent_endpoint.as_fd(), &mut bytes))? != bytes.len() {
            bail!("Missing crash helper PID");
        }
        let helper_pid = Pid::from_ne_bytes(bytes);
        if helper_pid <= 0 {
            bail!("Invalid crash helper PID");
        }
        Ok(helper_pid)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launcher_must_exit_successfully_and_report_a_pid() {
        for program in [c"/bin/false", c"/bin/true"] {
            let (server, _client) = IPCChannel::new().unwrap().deconstruct();
            let result =
                CrashHelperClient::spawn_crash_helper(program, 3, c"/tmp", server, c"test");
            assert!(result.is_err());
        }
    }
}
