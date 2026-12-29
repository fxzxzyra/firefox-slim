/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use crate::messages::{self, MessageError};
use nix::errno::Errno;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum IPCError {
    #[error(transparent)]
    BadMessage(#[from] MessageError),
    #[error("Invalid ancillary data was provided")]
    InvalidAncillary,
    #[error("An operation timed out")]
    Timeout,
    #[error("Unexpected message of kind: {0:?}")]
    UnexpectedMessage(messages::Kind),
    #[error("poll() call failed with error: {0}")]
    PollFailure(Errno),
    #[error("Could not set socket in non-blocking mode: {0}")]
    SocketNonBlockError(Errno),
    #[error("Could not change the socket close-on-exec flag: {0}")]
    SocketCloexecError(Errno),
    #[error("Could not create a socket pair: {0}")]
    SocketpairFailure(Errno),
    #[error("sendmsg() call failed with error: {0}")]
    SendFailure(Errno),
    #[error("Sending {expected} bytes failed, only {sent} bytes sent")]
    SendTooShort { expected: usize, sent: usize },
    #[error("recvmsg() call failed with error: {0}")]
    ReceiveFailure(Errno),
    #[error("Receiving {expected} bytes failed, only {received} bytes received")]
    ReceiveTooShort { expected: usize, received: usize },
}
