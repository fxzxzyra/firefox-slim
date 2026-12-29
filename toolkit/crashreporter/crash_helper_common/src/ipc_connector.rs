/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use crate::{
    errors::IPCError,
    ignore_eintr,
    messages::{self, Header, Message},
};

use nix::{
    cmsg_space,
    errno::Errno,
    fcntl::{
        fcntl,
        FcntlArg::{F_GETFL, F_SETFD, F_SETFL},
        FdFlag, OFlag,
    },
    poll::{poll, PollFd, PollFlags, PollTimeout},
    sys::socket::{
        recvmsg, sendmsg, socketpair, AddressFamily, ControlMessage, ControlMessageOwned, MsgFlags,
        SockFlag, SockType,
    },
};
use std::{
    io::{IoSlice, IoSliceMut},
    os::fd::{AsFd, AsRawFd, BorrowedFd, FromRawFd, IntoRawFd, OwnedFd, RawFd},
};

pub enum IPCEvent {
    Message(IPCConnectorKey, Header, Vec<u8>, Vec<AncillaryData>),
    Disconnect(IPCConnectorKey),
}

pub type AncillaryData = OwnedFd;

pub const CONNECTOR_ANCILLARY_DATA_LEN: usize = 1;

#[repr(C)]
pub struct RawIPCConnector {
    pub socket: RawFd,
}

pub type IPCConnectorKey = RawFd;

pub struct IPCConnector {
    socket: OwnedFd,
}

impl AsFd for IPCConnector {
    fn as_fd(&self) -> BorrowedFd<'_> {
        self.socket.as_fd()
    }
}

impl IPCConnector {
    /// Return the server and client endpoints, both closed on exec.
    pub fn pair() -> Result<(Self, Self), IPCError> {
        let (server, client) = socketpair(
            AddressFamily::Unix,
            SockType::SeqPacket,
            None,
            SockFlag::SOCK_NONBLOCK | SockFlag::SOCK_CLOEXEC,
        )
        .map_err(IPCError::SocketpairFailure)?;
        Ok((Self { socket: server }, Self { socket: client }))
    }

    /// Only the server endpoint must survive exec when launching the helper.
    pub fn pair_for_launch() -> Result<(Self, Self), IPCError> {
        let (server, client) = Self::pair()?;
        fcntl(&server.socket, F_SETFD(FdFlag::empty())).map_err(IPCError::SocketCloexecError)?;
        Ok((server, client))
    }

    fn from_fd(socket: OwnedFd) -> Result<Self, IPCError> {
        fcntl(&socket, F_SETFD(FdFlag::FD_CLOEXEC)).map_err(IPCError::SocketCloexecError)?;
        let flags = OFlag::from_bits_retain(
            fcntl(&socket, F_GETFL).map_err(IPCError::SocketNonBlockError)?,
        );
        fcntl(&socket, F_SETFL(flags | OFlag::O_NONBLOCK))
            .map_err(IPCError::SocketNonBlockError)?;
        Ok(Self { socket })
    }

    pub fn from_ancillary(
        ancillary_data: [AncillaryData; CONNECTOR_ANCILLARY_DATA_LEN],
    ) -> Result<IPCConnector, IPCError> {
        let [socket] = ancillary_data;
        Self::from_fd(socket)
    }

    /// Create a connector from a raw connector structure holding a file
    /// descriptor. The newly created `IPCConnector` object takes ownership
    /// of the file descriptor contained in the `connector` argument.
    ///
    /// # Safety
    ///
    /// The `connector` argument must point to a `RawIPCConnector` object and
    /// the `socket` field of this structure must be an open file descriptor
    /// representing a connected Unix socket.
    pub unsafe fn from_raw_connector(connector: RawIPCConnector) -> Result<IPCConnector, IPCError> {
        IPCConnector::from_fd(OwnedFd::from_raw_fd(connector.socket))
    }

    pub fn into_ancillary(self) -> [AncillaryData; CONNECTOR_ANCILLARY_DATA_LEN] {
        [self.socket]
    }

    pub fn into_raw_connector(self) -> RawIPCConnector {
        RawIPCConnector {
            socket: self.socket.into_raw_fd(),
        }
    }

    pub fn key(&self) -> IPCConnectorKey {
        self.socket.as_raw_fd()
    }

    fn poll(&self, flags: PollFlags) -> Result<(), IPCError> {
        const IO_TIMEOUT_MS: u16 = 2_000;
        let timeout = PollTimeout::from(IO_TIMEOUT_MS);
        let res = ignore_eintr!(poll(
            &mut [PollFd::new(self.socket.as_fd(), flags)],
            timeout
        ));
        match res {
            Err(e) => Err(IPCError::PollFailure(e)),
            Ok(0) => Err(IPCError::Timeout),
            Ok(_) => Ok(()),
        }
    }

    pub fn send_message<T>(&self, message: T) -> Result<(), IPCError>
    where
        T: Message,
    {
        let expected_payload_len = message.payload_size();
        let expected_ancillary_len = message.ancillary_data_len();
        let (header, payload, ancillary_data) = message.encode();

        self.send(header.as_ref(), vec![])?;
        assert!(payload.len() == expected_payload_len);
        assert!(ancillary_data.len() == expected_ancillary_len);
        self.send(&payload, ancillary_data)
    }

    pub fn recv_reply<T>(&self) -> Result<T, IPCError>
    where
        T: Message,
    {
        let header = self.recv_header()?;

        if header.kind != T::kind() {
            return Err(IPCError::UnexpectedMessage(header.kind));
        }

        let (data, ancillary_data) = self.recv(header.size)?;
        T::decode(data, ancillary_data).map_err(IPCError::from)
    }

    fn send_nonblock(&self, buff: &[u8], fds: &[AncillaryData]) -> Result<(), IPCError> {
        let iov = [IoSlice::new(buff)];
        let scm_fds: Vec<i32> = fds.iter().map(|fd| fd.as_raw_fd()).collect();
        let scm = ControlMessage::ScmRights(&scm_fds);

        let res = ignore_eintr!(sendmsg::<()>(
            self.socket.as_raw_fd(),
            &iov,
            &[scm],
            MsgFlags::empty(),
            None
        ));

        match res {
            Ok(bytes_sent) => {
                if bytes_sent == buff.len() {
                    Ok(())
                } else {
                    Err(IPCError::SendTooShort {
                        expected: buff.len(),
                        sent: bytes_sent,
                    })
                }
            }
            Err(code) => Err(IPCError::SendFailure(code)),
        }
    }

    fn send(&self, buff: &[u8], fds: Vec<AncillaryData>) -> Result<(), IPCError> {
        let res = self.send_nonblock(buff, &fds);
        match res {
            Err(IPCError::SendFailure(Errno::EAGAIN)) => {
                // If the socket was not ready to send data wait for it to
                // become unblocked then retry sending just once.
                self.poll(PollFlags::POLLOUT)?;
                self.send_nonblock(buff, &fds)
            }
            _ => res,
        }
    }

    pub(crate) fn recv_header(&self) -> Result<messages::Header, IPCError> {
        let (header, _) = self.recv(messages::HEADER_SIZE)?;
        messages::Header::decode(header).map_err(IPCError::BadMessage)
    }

    fn recv_nonblock(
        &self,
        expected_size: usize,
    ) -> Result<(Vec<u8>, Vec<AncillaryData>), IPCError> {
        let mut buff: Vec<u8> = vec![0; expected_size];
        let mut cmsg_buffer = cmsg_space!(RawFd);
        let mut iov = [IoSliceMut::new(&mut buff)];

        let res = ignore_eintr!(recvmsg::<()>(
            self.socket.as_raw_fd(),
            &mut iov,
            Some(&mut cmsg_buffer),
            MsgFlags::empty(),
        ))
        .map_err(IPCError::ReceiveFailure)?;

        let mut owned_fds = Vec::<OwnedFd>::with_capacity(1);
        let cmsgs = res.cmsgs().map_err(IPCError::ReceiveFailure)?;
        for cmsg in cmsgs {
            if let ControlMessageOwned::ScmRights(fds) = cmsg {
                owned_fds.extend(fds.iter().map(|&fd| unsafe { OwnedFd::from_raw_fd(fd) }));
            } else {
                return Err(IPCError::InvalidAncillary);
            }
        }

        if res.bytes != expected_size {
            return Err(IPCError::ReceiveTooShort {
                expected: expected_size,
                received: res.bytes,
            });
        }

        Ok((buff, owned_fds))
    }

    pub(crate) fn recv(
        &self,
        expected_size: usize,
    ) -> Result<(Vec<u8>, Vec<AncillaryData>), IPCError> {
        let res = self.recv_nonblock(expected_size);
        match res {
            Err(IPCError::ReceiveFailure(Errno::EAGAIN)) => {
                // If the socket was not ready to receive data wait for it to
                // become unblocked then retry receiving just once.
                self.poll(PollFlags::POLLIN)?;
                self.recv_nonblock(expected_size)
            }
            _ => res,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use nix::fcntl::FcntlArg::F_GETFD;

    #[test]
    fn only_the_launch_server_survives_exec() {
        let check = |endpoint: &IPCConnector, inheritable: bool| {
            let flags = fcntl(endpoint, F_GETFD).unwrap();
            assert_eq!(flags & FdFlag::FD_CLOEXEC.bits() == 0, inheritable);
            assert_ne!(
                fcntl(endpoint, F_GETFL).unwrap() & OFlag::O_NONBLOCK.bits(),
                0
            );
        };
        let (server, client) = IPCConnector::pair().unwrap();
        check(&server, false);
        check(&client, false);
        let (server, client) = IPCConnector::pair_for_launch().unwrap();
        check(&server, true);
        check(&client, false);
        let server =
            unsafe { IPCConnector::from_raw_connector(server.into_raw_connector()) }.unwrap();
        check(&server, false);
    }
}
