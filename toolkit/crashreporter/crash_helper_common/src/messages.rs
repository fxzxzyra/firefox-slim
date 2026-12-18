/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use bytes::{Buf, BufMut, Bytes, BytesMut, TryGetError};
use minidump_writer::minidump_writer::{AuxvType, DirectAuxvDumpInfo};
use num_derive::{FromPrimitive, ToPrimitive};
use num_traits::FromPrimitive;
use std::{
    array::TryFromSliceError,
    ffi::{CString, FromBytesWithNulError, NulError, OsString},
    mem::size_of,
};
use thiserror::Error;

use crate::{
    breakpad::Pid, ipc_connector::CONNECTOR_ANCILLARY_DATA_LEN,
    platform::PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN, AncillaryData, BreakpadString, GeckoChildId,
    ProcessHandle, RawThreadHandle, ThreadHandle,
};
use crate::{AsRawThreadHandle, FromRawThreadHandle};

#[derive(Debug, Error)]
pub enum MessageError {
    #[error("Nul terminator found within a string")]
    InteriorNul(#[from] NulError),
    #[error("The message contained invalid ancillary data")]
    InvalidAncillary,
    #[error("The message contained an invalid payload")]
    InvalidData,
    #[error("Message kind is invalid")]
    InvalidKind,
    #[error("Invalid message size")]
    InvalidSize(#[from] TryFromSliceError),
    #[error("Missing ancillary data")]
    MissingAncillary,
    #[error("Missing nul terminator")]
    MissingNul(#[from] FromBytesWithNulError),
    #[error("Truncated message")]
    Truncated(#[from] TryGetError),
    #[error("Unexpected ancillary data")]
    UnexpectedAncillaryData,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, FromPrimitive, ToPrimitive, PartialEq)]
pub enum Kind {
    /// Set the path of a file or folder used by the crash helper
    SetPath = 1,
    /// Get the path of a file or folder used by the crash helper
    GetPath = 2,
    /// Holds a path, used as a reply for `GetPath`
    PathReply = 3,
    /// Request the transfer of an already generated minidump of the specified
    /// process back to the client.
    TransferMinidump = 4,
    /// Request the generation of a minidump of the specified process.
    GenerateMinidump = 5,
    /// Reply holding information about a minidump, can be used as a response
    /// for both a `TransferMinidump` and `GenerateMinidump` message.
    MinidumpReply = 6,
    /// Register and unregister additional information for the auxiliary
    /// vector of a process.
    RegisterAuxvInfo = 9,
    UnregisterAuxvInfo = 10,
    /// Register a new child process and carry over the IPC channel it will use
    /// to talk to the crash helper. This is sent from the main process to the
    /// crash helper.
    RegisterChildProcess = 11,
    /// Message sent by all processes checking-in with the crash helper. After
    /// this message has been received the crash helper is capable of dumping
    /// the sending process.
    ProcessRendezVous = 12,
}

// Bytes helpers to serialize/deserialize values not supported directly by the
// `bytes` crate. Note that all of these could be implemented by simply
// transmuting a generic type T into an appropriate byte-sized slice. However
// doing so for arbitrary objects would also copy whatever data might be in
// the padding between the fields or at the end of the object, potentially
// creating a channel to leak information from a process, which is why we only
// have helpers for types that we know are not padded.

trait BytesMutExtensions {
    fn put_usize_ne(&mut self, n: usize);
    fn put_pid_ne(&mut self, pid: Pid);
    fn put_vec(&mut self, vec: &[u8]);
}

impl BytesMutExtensions for BytesMut {
    fn put_usize_ne(&mut self, n: usize) {
        #[cfg(target_pointer_width = "32")]
        self.put_u32_ne(n as u32);
        #[cfg(target_pointer_width = "64")]
        self.put_u64_ne(n as u64);
    }

    fn put_pid_ne(&mut self, pid: Pid) {
        self.put_i32_ne(pid);
    }

    fn put_vec(&mut self, vec: &[u8]) {
        self.put_usize_ne(vec.len());
        self.put_slice(vec);
    }
}

trait BytesExtensions {
    fn try_get_usize_ne(&mut self) -> Result<usize, TryGetError>;
    fn try_get_pid_ne(&mut self) -> Result<Pid, TryGetError>;
    fn try_get_vec(&mut self) -> Result<Vec<u8>, TryGetError>;
}

impl BytesExtensions for Bytes {
    fn try_get_usize_ne(&mut self) -> Result<usize, TryGetError> {
        #[cfg(target_pointer_width = "32")]
        return self.try_get_u32_ne().map(|v| v as usize);
        #[cfg(target_pointer_width = "64")]
        return self.try_get_u64_ne().map(|v| v as usize);
    }

    fn try_get_pid_ne(&mut self) -> Result<Pid, TryGetError> {
        self.try_get_i32_ne()
    }

    fn try_get_vec(&mut self) -> Result<Vec<u8>, TryGetError> {
        let len = self.try_get_usize_ne()?;
        let mut vec = vec![0u8; len];
        self.try_copy_to_slice(vec.as_mut_slice())?;
        Ok(vec)
    }
}

pub trait Message {
    fn kind() -> Kind;
    fn payload_size(&self) -> usize;
    fn ancillary_data_len(&self) -> usize;
    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>);
    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError>
    where
        Self: Sized;
}

/* Message header, all messages are prefixed with this. The header is sent as
 * a single message over the underlying transport and contains the size of the
 * message payload as well as the type of the message. This allows the receiver
 * to validate and prepare for the reception of the payload. */

pub const HEADER_SIZE: usize = size_of::<Kind>() + size_of::<usize>();

pub struct Header {
    pub kind: Kind,
    pub size: usize,
}

impl Header {
    fn encode(kind: Kind, size: usize) -> Bytes {
        let mut buffer = BytesMut::with_capacity(HEADER_SIZE);

        buffer.put_u8(kind as u8);
        buffer.put_usize_ne(size);
        debug_assert!(buffer.len() == HEADER_SIZE, "Header size mismatch");
        buffer.freeze()
    }

    pub fn decode(buffer: Vec<u8>) -> Result<Header, MessageError> {
        let mut buffer = Bytes::from(buffer);
        let kind = buffer.try_get_u8()?;
        let kind = Kind::from_u8(kind).ok_or(MessageError::InvalidKind)?;
        let size = buffer.try_get_usize_ne()?;

        Ok(Header { kind, size })
    }
}

/* Message used to change a path used by the crash helper. */

#[repr(u8)]
#[derive(Copy, Clone, Debug, FromPrimitive, ToPrimitive, PartialEq)]
pub enum PathType {
    /// The folder where crash reports are generated.
    CrashReports = 1,
}

pub struct SetPath {
    pub path_type: PathType,
    pub path: OsString,
}

impl SetPath {
    pub fn new(path_type: PathType, path: OsString) -> Self {
        Self { path_type, path }
    }
}

impl Message for SetPath {
    fn kind() -> Kind {
        Kind::SetPath
    }

    fn payload_size(&self) -> usize {
        let path_len = self.path.bytes_len();
        (size_of::<PathType>() + size_of::<usize>())
            .checked_add(path_len)
            .unwrap()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());
        let path = self.path.serialize();
        payload.put_u8(self.path_type as u8);
        payload.put_vec(&path);

        (header, payload.freeze(), vec![])
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let path_type = data.try_get_u8()?;
        let path_type = PathType::from_u8(path_type).ok_or(MessageError::InvalidData)?;
        let path = data.try_get_vec()?;
        let path = <OsString as BreakpadString>::deserialize(path)
            .map_err(|_| MessageError::InvalidData)?;

        Ok(Self { path_type, path })
    }
}

/* Message used to retrieve a path used by the crash helper. */

pub struct GetPath {
    pub path_type: PathType,
}

impl GetPath {
    pub fn new(path_type: PathType) -> Self {
        Self { path_type }
    }
}

impl Message for GetPath {
    fn kind() -> Kind {
        Kind::GetPath
    }

    fn payload_size(&self) -> usize {
        size_of::<PathType>()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());
        payload.put_u8(self.path_type as u8);

        (header, payload.freeze(), vec![])
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let path_type = data.try_get_u8()?;
        let path_type = PathType::from_u8(path_type).ok_or(MessageError::InvalidData)?;

        Ok(Self { path_type })
    }
}

/* Message used as a reply to a `GetPath` message. */

pub struct PathReply {
    pub path: OsString,
}

impl PathReply {
    pub fn new(path: OsString) -> Self {
        Self { path }
    }
}

impl Message for PathReply {
    fn kind() -> Kind {
        Kind::PathReply
    }

    fn payload_size(&self) -> usize {
        let path_len = self.path.bytes_len();
        size_of::<usize>().checked_add(path_len).unwrap()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());
        let path = self.path.serialize();
        payload.put_vec(&path);

        (header, payload.freeze(), vec![])
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let path = data.try_get_vec()?;
        let path = <OsString as BreakpadString>::deserialize(path)
            .map_err(|_| MessageError::InvalidData)?;

        Ok(Self { path })
    }
}

/* Transfer minidump message, used to request the minidump which has been
 * generated for the specified process id. */

pub struct TransferMinidump {
    pub id: GeckoChildId,
}

impl TransferMinidump {
    pub fn new(id: GeckoChildId) -> TransferMinidump {
        TransferMinidump { id }
    }
}

impl Message for TransferMinidump {
    fn kind() -> Kind {
        Kind::TransferMinidump
    }

    fn payload_size(&self) -> usize {
        size_of::<GeckoChildId>()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());
        payload.put_i32_ne(self.id);

        (header, payload.freeze(), vec![])
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);
        let id = data.try_get_i32_ne()?;

        Ok(TransferMinidump { id })
    }
}

/* Generate minidump message, used to request the generation of a minidump for
 * the specified process id. */

pub struct GenerateMinidump {
    pub id: GeckoChildId,
    pub target_thread: ThreadHandle,
}

impl GenerateMinidump {
    pub fn new(id: GeckoChildId, target_thread: ThreadHandle) -> Self {
        Self { id, target_thread }
    }
}

impl Message for GenerateMinidump {
    fn kind() -> Kind {
        Kind::GenerateMinidump
    }

    fn payload_size(&self) -> usize {
        size_of::<GeckoChildId>() + size_of::<RawThreadHandle>()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());
        payload.put_i32_ne(self.id);
        payload.put_i32_ne(self.target_thread.as_raw_handle());

        let ancillary_data = vec![];

        (header, payload.freeze(), ancillary_data)
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);
        let id = data.try_get_i32_ne()?;
        let target_thread = unsafe { ThreadHandle::from_raw_handle(data.try_get_i32_ne()?) };
        Ok(Self { id, target_thread })
    }
}

/* Minidump generation reply, received from the server after having sent a
 * `TransferMinidump` or `GenerateMinidump` message. */

pub struct MinidumpReply {
    pub path: OsString,
    pub error: Option<CString>,
}

impl MinidumpReply {
    pub fn new(path: OsString, error: Option<CString>) -> Self {
        Self { path, error }
    }
}

impl Message for MinidumpReply {
    fn kind() -> Kind {
        Kind::MinidumpReply
    }

    fn payload_size(&self) -> usize {
        let path_len = self.path.bytes_len();
        (size_of::<usize>() * 2)
            .checked_add(path_len)
            .and_then(|l| {
                l.checked_add(
                    self.error
                        .as_ref()
                        .map_or(0, |error| error.as_bytes().len()),
                )
            })
            .unwrap()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());

        let path_bytes = self.path.serialize();
        let error_bytes = self
            .error
            .as_ref()
            .map_or(Vec::new(), |error| Vec::from(error.as_bytes()));

        payload.put_vec(&path_bytes);
        payload.put_vec(&error_bytes);

        (header, payload.freeze(), vec![])
    }

    fn decode(data: Vec<u8>, ancillary_data: Vec<AncillaryData>) -> Result<Self, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let path = data.try_get_vec()?;
        let path = <OsString as BreakpadString>::deserialize(path)
            .map_err(|_| MessageError::InvalidData)?;

        let error = data.try_get_vec()?;
        let error = if error.is_empty() {
            None
        } else {
            Some(CString::new(error)?)
        };

        Ok(Self::new(path, error))
    }
}

/* Message used to send information about a process' auxiliary vector. */

pub struct RegisterAuxvInfo {
    pub id: GeckoChildId,
    pub auxv_info: DirectAuxvDumpInfo,
}

impl RegisterAuxvInfo {
    pub fn new(id: GeckoChildId, auxv_info: DirectAuxvDumpInfo) -> RegisterAuxvInfo {
        RegisterAuxvInfo { id, auxv_info }
    }
}

impl Message for RegisterAuxvInfo {
    fn kind() -> Kind {
        Kind::RegisterAuxvInfo
    }

    fn payload_size(&self) -> usize {
        // A bit hacky but we'll change this when we make
        // serialization/deserialization later.
        size_of::<GeckoChildId>() + (size_of::<AuxvType>() * 4)
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());

        payload.put_i32_ne(self.id);
        // AuxvType is the size of a pointer
        payload.put_usize_ne(self.auxv_info.program_header_count as usize);
        payload.put_usize_ne(self.auxv_info.program_header_address as usize);
        payload.put_usize_ne(self.auxv_info.linux_gate_address as usize);
        payload.put_usize_ne(self.auxv_info.entry_address as usize);

        (header, payload.freeze(), vec![])
    }

    fn decode(
        data: Vec<u8>,
        ancillary_data: Vec<AncillaryData>,
    ) -> Result<RegisterAuxvInfo, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let id = data.try_get_i32_ne()?;
        let program_header_count = data.try_get_usize_ne()? as AuxvType;
        let program_header_address = data.try_get_usize_ne()? as AuxvType;
        let linux_gate_address = data.try_get_usize_ne()? as AuxvType;
        let entry_address = data.try_get_usize_ne()? as AuxvType;

        let auxv_info = DirectAuxvDumpInfo {
            program_header_count,
            program_header_address,
            entry_address,
            linux_gate_address,
        };

        Ok(RegisterAuxvInfo { id, auxv_info })
    }
}

/* Message used to inform the crash helper that a process' auxiliary vector
 * information is not needed anymore. */

pub struct UnregisterAuxvInfo {
    pub id: GeckoChildId,
}

impl UnregisterAuxvInfo {
    pub fn new(id: GeckoChildId) -> UnregisterAuxvInfo {
        UnregisterAuxvInfo { id }
    }
}

impl Message for UnregisterAuxvInfo {
    fn kind() -> Kind {
        Kind::UnregisterAuxvInfo
    }

    fn payload_size(&self) -> usize {
        size_of::<GeckoChildId>()
    }

    fn ancillary_data_len(&self) -> usize {
        0
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());

        payload.put_i32_ne(self.id);

        (header, payload.freeze(), vec![])
    }

    fn decode(
        data: Vec<u8>,
        ancillary_data: Vec<AncillaryData>,
    ) -> Result<UnregisterAuxvInfo, MessageError> {
        if !ancillary_data.is_empty() {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);

        let id = data.try_get_i32_ne()?;

        Ok(UnregisterAuxvInfo { id })
    }
}

/* Message sent from the main process to the crash helper to register a new
 * child process which is about to be spawned. This message contains the IPC
 * endpoint which the crash helper will use to talk to the child. */

pub struct RegisterChildProcess {
    pub id: GeckoChildId,
    pub ancillary_data: [AncillaryData; CONNECTOR_ANCILLARY_DATA_LEN],
}

impl RegisterChildProcess {
    pub fn new(
        id: GeckoChildId,
        ancillary_data: [AncillaryData; CONNECTOR_ANCILLARY_DATA_LEN],
    ) -> RegisterChildProcess {
        RegisterChildProcess { id, ancillary_data }
    }
}

impl Message for RegisterChildProcess {
    fn kind() -> Kind {
        Kind::RegisterChildProcess
    }

    fn payload_size(&self) -> usize {
        size_of::<GeckoChildId>()
    }

    fn ancillary_data_len(&self) -> usize {
        self.ancillary_data.len()
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());

        payload.put_i32_ne(self.id);

        (header, payload.freeze(), self.ancillary_data.into())
    }

    fn decode(
        data: Vec<u8>,
        ancillary_data: Vec<AncillaryData>,
    ) -> Result<RegisterChildProcess, MessageError> {
        let mut data = Bytes::from(data);

        let id = data.try_get_i32_ne()?;

        let mut iter = ancillary_data.into_iter();
        let ancillary_data: [AncillaryData; CONNECTOR_ANCILLARY_DATA_LEN] =
            [iter.next().ok_or(MessageError::MissingAncillary)?];

        Ok(RegisterChildProcess { id, ancillary_data })
    }
}

/* Message sent by all processes checking-in with the crash helper. After
 * this message has been received the crash helper is capable of dumping. The
 * message contains information on whether the sending process managed to set
 * itself up for being dumped, its PID plus platform-specific information that
 * might be needed by the crash helper to dump it. */

pub struct ProcessRendezVous {
    pub dumpable: bool,
    pub child_pid: Pid,
    pub id: GeckoChildId,
    pub ancillary_data: [AncillaryData; PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN],
}

impl ProcessRendezVous {
    pub fn new(
        dumpable: bool,
        child_pid: Pid,
        id: GeckoChildId,
        ancillary_data: [AncillaryData; PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN],
    ) -> ProcessRendezVous {
        ProcessRendezVous {
            dumpable,
            child_pid,
            id,
            ancillary_data,
        }
    }

    pub fn get_process_handle(self) -> ProcessHandle {
        use crate::FromRawProcessHandle;
        ProcessHandle::from_raw_handle(self.child_pid)
    }
}

impl Message for ProcessRendezVous {
    fn kind() -> Kind {
        Kind::ProcessRendezVous
    }

    fn payload_size(&self) -> usize {
        size_of::<u8>() + size_of::<Pid>() + size_of::<GeckoChildId>()
    }

    fn ancillary_data_len(&self) -> usize {
        PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN
    }

    fn encode(self) -> (Bytes, Bytes, Vec<AncillaryData>) {
        let header = Header::encode(Self::kind(), self.payload_size());
        let mut payload = BytesMut::with_capacity(self.payload_size());

        payload.put_u8(self.dumpable.into());
        payload.put_pid_ne(self.child_pid);
        payload.put_i32_ne(self.id);

        (header, payload.freeze(), self.ancillary_data.into())
    }

    fn decode(
        data: Vec<u8>,
        ancillary_data: Vec<AncillaryData>,
    ) -> Result<ProcessRendezVous, MessageError> {
        #[allow(clippy::absurd_extreme_comparisons)]
        if ancillary_data.len() < PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN {
            return Err(MessageError::MissingAncillary);
        } else if ancillary_data.len() > PROCESS_RENDEZVOUS_ANCILLARY_DATA_LEN {
            return Err(MessageError::UnexpectedAncillaryData);
        }

        let mut data = Bytes::from(data);
        let dumpable = data.try_get_u8()? != 0;
        let child_pid = data.try_get_pid_ne()?;
        let id = data.try_get_i32_ne()?;
        let ancillary_data = ancillary_data.try_into().unwrap();

        Ok(ProcessRendezVous {
            dumpable,
            child_pid,
            id,
            ancillary_data,
        })
    }
}
