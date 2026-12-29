/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use thiserror::Error;

#[derive(Debug, Error)]
pub enum ProcessReaderError {
    #[error("goblin failed to parse a module")]
    GoblinError(#[from] goblin::error::Error),
    #[error("Could not read from the target process address space")]
    ReadFromProcessError(#[from] ReadError),
    #[error("Could not attach to the target process")]
    AttachError(#[from] PtraceError),
    #[error("Note not found")]
    NoteNotFound,
    #[error("waitpid() failed when attaching to the process")]
    WaitPidError,
    #[error("Module not found")]
    ModuleNotFound,
    #[error("IO error for file {0}")]
    IOError(#[from] std::io::Error),
}

#[derive(Debug, Error)]
pub enum ReadError {
    #[error("ptrace-specific error")]
    PtraceError(#[from] PtraceError),
    #[error("The requested read is too large")]
    TooLarge,
}

#[derive(Debug, Error)]
pub enum PtraceError {
    #[error("Could not read from the target process address space")]
    ReadError(#[source] std::io::Error),
    #[error("Could not trace the process")]
    TraceError(#[source] std::io::Error),
}
