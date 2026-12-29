/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/******************************************************************************
 * Wrappers used to call into Breakpad code                                   *
 ******************************************************************************/

use crate::crash_generation::{finalize_breakpad_minidump, get_auxv_info, CrashGenerator};
use anyhow::{Context, Result};
use crash_helper_common::{messages::ProcessRendezVous, DirectAuxvDumpInfo, ExtraCrashData, Pid};
use std::os::fd::{AsRawFd, OwnedFd, RawFd};
use std::{
    ffi::{c_char, c_void, CStr, CString, OsStr, OsString},
    os::unix::ffi::{OsStrExt, OsStringExt},
    path::PathBuf,
    ptr::NonNull,
    sync::{Mutex, MutexGuard},
};

extern "C" {
    fn CrashGenerationServer_init(
        socket: RawFd,
        minidump_path: *const c_char,
        generator: *const c_void,
        dump_cb: unsafe extern "C" fn(*const c_void, Pid, Option<&ExtraCrashData>, *const c_char),
        auxv_cb: unsafe extern "C" fn(*const c_void, Pid, *mut DirectAuxvDumpInfo) -> bool,
    ) -> *mut c_void;
    fn CrashGenerationServer_shutdown(server: *mut c_void);
    fn CrashGenerationServer_set_path(server: *mut c_void, path: *const c_char);
    fn WriteMinidumpForProcess(
        aPid: Pid,
        aBlamedThread: Pid,
        auxv: Option<&DirectAuxvDumpInfo>,
        aDumpPath: *const c_char,
        aResultPath: *mut c_char,
        aResultLen: usize,
    ) -> bool;
}

pub(crate) struct BreakpadCrashGenerator {
    ptr: NonNull<c_void>,
    // Both resources must outlive the server thread joined in Drop.
    generator: Box<Mutex<CrashGenerator>>,
    _socket: OwnedFd,
}

impl BreakpadCrashGenerator {
    pub(crate) fn new(socket: OwnedFd, path: OsString, client: &ProcessRendezVous) -> Result<Self> {
        let dump_path = CString::new(path.as_bytes())?;
        let mut generator = CrashGenerator::new(client.child_pid, path);
        generator.register(client);
        let generator = Box::new(Mutex::new(generator));
        // SAFETY: The boxed mutex has a stable address until shutdown and
        // Breakpad copies the path before returning.
        let server = unsafe {
            CrashGenerationServer_init(
                socket.as_raw_fd(),
                dump_path.as_ptr(),
                std::ptr::from_ref(generator.as_ref()).cast(),
                finalize_breakpad_minidump,
                get_auxv_info,
            )
        };
        Ok(Self {
            ptr: NonNull::new(server).context("Could not initialize Breakpad crash generator")?,
            generator,
            _socket: socket,
        })
    }

    pub(crate) fn generator(&self) -> MutexGuard<'_, CrashGenerator> {
        self.generator.lock().unwrap()
    }

    pub(crate) fn set_path(&self, path: &OsStr) -> Result<()> {
        let path = CString::new(path.as_bytes())?;
        // SAFETY: SetPath copies the string before returning.
        unsafe { CrashGenerationServer_set_path(self.ptr.as_ptr(), path.as_ptr()) };
        Ok(())
    }

    pub(crate) fn generate_minidump(
        process: Pid,
        thread: Pid,
        auxv: Option<&DirectAuxvDumpInfo>,
        dump_path: PathBuf,
    ) -> Option<PathBuf> {
        // VVVVVVVV-WWWW-XXXX-YYYY-ZZZZZZZZ.dmp
        const MINIDUMP_FILENAME_LEN: usize = 40;

        let path = CString::new(dump_path.into_os_string().into_vec()).ok()?;
        // Include the separator and the trailing nul.
        let mut output_path = vec![0u8; path.as_bytes().len() + MINIDUMP_FILENAME_LEN + 2];

        let res = unsafe {
            WriteMinidumpForProcess(
                process,
                thread,
                auxv,
                path.as_ptr(),
                output_path.as_mut_ptr().cast(),
                output_path.len(),
            )
        };

        if !res {
            return None;
        }
        let path = CStr::from_bytes_until_nul(&output_path).ok()?;
        Some(PathBuf::from(OsStr::from_bytes(path.to_bytes())))
    }
}

impl Drop for BreakpadCrashGenerator {
    fn drop(&mut self) {
        // SAFETY: The pointers we're passing are guaranteed to be non-null and
        // valid since we created them ourselves during construction.
        unsafe {
            CrashGenerationServer_shutdown(self.ptr.as_ptr());
        }
    }
}
