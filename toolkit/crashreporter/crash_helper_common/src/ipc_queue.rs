/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use thiserror::Error;

use crate::{errors::IPCError, messages::MessageError, platform::PlatformError};

/*****************************************************************************
 * Error definitions                                                         *
 *****************************************************************************/

#[derive(Debug, Error)]
pub enum IPCQueueError {
    #[error("Could not wait for events: {0}")]
    WaitError(PlatformError),
    #[error("Underlying IPC connector error: {0}")]
    IPCError(#[from] IPCError),
    #[error("Underlying message error: {0}")]
    MessageError(#[from] MessageError),
}

pub use unix::IPCQueue;

pub(crate) mod unix;
