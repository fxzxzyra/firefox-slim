/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/******************************************************************************
 * Wrappers used to call into Breakpad code                                   *
 ******************************************************************************/

use crate::crash_generation::CrashGenerator;

use super::crash_generation::get_auxv_info;

use anyhow::{bail, Result};
use crash_helper_common::{
    BreakpadChar, BreakpadData, BreakpadRawData, ExtraCrashData, GeckoChildId, Pid,
    RawProcessHandle, RawThreadHandle,
};
use minidump_writer::minidump_writer::DirectAuxvDumpInfo;
use std::os::fd::{FromRawFd, OwnedFd};
use std::{
    ffi::{c_void, CStr, CString, OsStr, OsString},
    os::unix::ffi::{OsStrExt, OsStringExt},
    path::PathBuf,
    ptr::NonNull,
    sync::Mutex,
};

#[repr(C)]
pub struct BreakpadProcessId {
    pub pid: Pid,
}

// Note that the `generator` field and function parameter should be of type
// `*const Mutex<CrashGenerator>` but that doesn't work because `Mutex<>` is
// not FFI-safe. We don't care about that because the C code only ever sees the
// pointer and all the manipulation is done in Rust, so we just morph the type
// when we need it to avoid the warning.
#[repr(C)]
pub struct BreakpadContext {
    callback: unsafe extern "C" fn(
        *const c_void,
        BreakpadProcessId,
        Option<&ExtraCrashData>,
        *const BreakpadChar,
    ),
    generator: *const Mutex<CrashGenerator>,
}

extern "C" {
    #[allow(improper_ctypes)]
    fn CrashGenerationServer_init(
        breakpad_data: BreakpadRawData,
        minidump_path: *const BreakpadChar,
        context: *mut BreakpadContext,
        auxv_cb: extern "C" fn(Pid, *mut DirectAuxvDumpInfo) -> bool,
    ) -> *mut c_void;
    fn CrashGenerationServer_shutdown(server: *mut c_void);
    fn CrashGenerationServer_set_path(server: *mut c_void, path: *const BreakpadChar);
    fn WriteMinidumpForProcess(
        aId: GeckoChildId,
        aPid: RawProcessHandle,
        aBlamedThread: RawThreadHandle,
        auxv_cb: extern "C" fn(Pid, *mut DirectAuxvDumpInfo) -> bool,
        aDumpPath: *const BreakpadChar,
        aResultPath: *mut BreakpadChar,
        aResultLen: usize,
    ) -> bool;
}

pub(crate) struct BreakpadCrashGenerator {
    ptr: NonNull<c_void>,
    #[allow(
        unused,
        reason = "The context is used by Breakpad so we need to keep it alive"
    )]
    context: Box<BreakpadContext>,
    #[allow(
        unused,
        reason = "This socket is used by Breakpad so it must be closed on Drop() as we own it"
    )]
    breakpad_socket: OwnedFd,
}

// Safety: We own the pointer to the Breakpad C++ CrashGeneration server object
// so we can safely transfer this object to another thread.
unsafe impl Send for BreakpadCrashGenerator {}

// Safety: All mutations to the pointer to the Breakpad C++ CrashGeneration
// server happen within this object meaning it's safe to read it from different
// threads.
unsafe impl Sync for BreakpadCrashGenerator {}

impl BreakpadCrashGenerator {
    pub(crate) fn new(
        breakpad_data: BreakpadData,
        path: OsString,
        generator: &'static Mutex<CrashGenerator>,
        finalize_callback: unsafe extern "C" fn(
            *const c_void,
            BreakpadProcessId,
            Option<&ExtraCrashData>,
            *const BreakpadChar,
        ),
    ) -> Result<BreakpadCrashGenerator> {
        let breakpad_raw_data = breakpad_data.into_raw();
        let path = CString::new(path.into_vec())?;
        let mut context = Box::new(BreakpadContext {
            callback: finalize_callback,
            generator: generator as *const Mutex<CrashGenerator>,
        });

        // SAFETY: Calling into breakpad code with parameters that have been previously validated.
        let breakpad_server = unsafe {
            CrashGenerationServer_init(
                breakpad_raw_data,
                path.as_ptr(),
                &mut *context,
                get_auxv_info,
            )
        };

        if breakpad_server.is_null() {
            bail!("Could not initialize Breakpad crash generator");
        }

        // SAFETY: We already verified that the pointers are non-null and the
        // breakpad socket is a valid file descriptor. We store it in an owned
        // file descriptor because we're taking ownership
        // of it and we want it closed when we shut down the crash generation
        // server.
        Ok(unsafe {
            BreakpadCrashGenerator {
                ptr: NonNull::new(breakpad_server).unwrap_unchecked(),
                context,
                breakpad_socket: OwnedFd::from_raw_fd(breakpad_raw_data),
            }
        })
    }

    pub(crate) fn set_path(&self, path: &OsStr) -> Result<()> {
        let path = CString::new(path.as_bytes())?;
        // SAFETY: SetPath copies the string before returning.
        unsafe { CrashGenerationServer_set_path(self.ptr.as_ptr(), path.as_ptr()) };
        Ok(())
    }

    pub(crate) fn generate_minidump(
        id: GeckoChildId,
        process: RawProcessHandle,
        thread: RawThreadHandle,
        dump_path: PathBuf,
    ) -> Option<PathBuf> {
        // VVVVVVVV-WWWW-XXXX-YYYY-ZZZZZZZZ.dmp
        const MINIDUMP_FILENAME_LEN: usize = 40;

        let path = CString::new(dump_path.into_os_string().into_vec()).ok()?;
        // Include the separator and the trailing nul.
        let mut output_path = vec![0u8; path.as_bytes().len() + MINIDUMP_FILENAME_LEN + 2];

        let res = unsafe {
            WriteMinidumpForProcess(
                id,
                process,
                thread,
                get_auxv_info,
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
