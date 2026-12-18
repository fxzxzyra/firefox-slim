/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use thiserror::Error;

use crate::{errors::IPCError, platform::PlatformError};

/*****************************************************************************
 * Error definitions                                                         *
 *****************************************************************************/

#[derive(Debug, Error)]
pub enum IPCChannelError {
    #[error("Could not create connector: {0}")]
    Connector(#[from] IPCError),
    #[error("Could not create an IPC channel: {0}")]
    Channel(#[from] PlatformError),
}

pub use unix::{IPCChannel, IPCClientChannel};

pub(crate) mod unix;
