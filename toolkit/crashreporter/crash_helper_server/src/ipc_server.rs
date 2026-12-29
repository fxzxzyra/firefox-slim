/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use anyhow::{bail, Context, Result};
use crash_helper_common::{
    messages::{self, Header, Message, PathType, ProcessRendezVous},
    AncillaryData, GeckoChildId, IPCConnector, IPCConnectorKey, IPCEvent, IPCQueue, Pid,
};
use std::{collections::HashMap, ffi::OsString, os::fd::OwnedFd, rc::Rc};

use crate::breakpad_crash_generator::BreakpadCrashGenerator;

#[derive(PartialEq)]
pub enum IPCServerState {
    Running,
    ClientDisconnected,
}

#[derive(PartialEq)]
enum IPCEndpoint {
    /// A connection to the parent process
    Parent,
    /// A connection to the child process
    Child,
}

struct IPCConnection {
    /// The platform-specific connector used for this connection
    connector: Rc<IPCConnector>,
    /// The type of process on the other side of this connection
    endpoint: IPCEndpoint,
    /// The Gecko-assigned id, or 0 for the parent process.
    id: GeckoChildId,
    /// The native PID obtained during rendezvous.
    pid: Pid,
}

pub(crate) struct IPCServer {
    /// Platform-specific mechanism to wait for events. This will contain
    /// references to the connectors so needs to be the first element in
    /// the structure so that it's dropped first.
    queue: IPCQueue,
    connections: HashMap<IPCConnectorKey, IPCConnection>,
    breakpad_server: BreakpadCrashGenerator,
}

impl IPCServer {
    pub(crate) fn new(
        connector: IPCConnector,
        breakpad_socket: OwnedFd,
        minidump_path: OsString,
    ) -> Result<IPCServer> {
        let client = connector
            .recv_reply::<ProcessRendezVous>()
            .context("Client failed to rendez-vous")?;

        let breakpad_server = BreakpadCrashGenerator::new(breakpad_socket, minidump_path, &client)?;

        let connector = Rc::new(connector);
        let mut queue = IPCQueue::new();
        queue.add_connector(&connector);

        let mut connections = HashMap::with_capacity(10);
        connections.insert(
            connector.key(),
            IPCConnection {
                connector,
                endpoint: IPCEndpoint::Parent,
                id: 0,
                pid: client.child_pid,
            },
        );

        Ok(IPCServer {
            queue,
            connections,
            breakpad_server,
        })
    }

    pub(crate) fn run(&mut self) -> Result<IPCServerState> {
        let events = self.queue.wait_for_events()?;

        for event in events.into_iter() {
            match event {
                IPCEvent::Message(key, header, payload, ancillary_data) => {
                    if let Err(error) = self.handle_message(key, &header, payload, ancillary_data) {
                        log::error!(
                            "Error {error:#} when handling a message of kind {:?}",
                            header.kind
                        );
                    }
                }
                IPCEvent::Disconnect(key) => {
                    let connection = self
                        .connections
                        .remove(&key)
                        .expect("Disconnection event but no corresponding connection");

                    self.breakpad_server
                        .generator()
                        .disconnect(connection.pid, connection.id);

                    if connection.endpoint == IPCEndpoint::Parent {
                        // The main process disconnected, leave
                        return Ok(IPCServerState::ClientDisconnected);
                    }
                }
            }
        }

        Ok(IPCServerState::Running)
    }

    fn handle_message(
        &mut self,
        key: IPCConnectorKey,
        header: &Header,
        data: Vec<u8>,
        ancillary_data: Vec<AncillaryData>,
    ) -> Result<()> {
        let connection = self
            .connections
            .get(&key)
            .expect("Event received on non-existing connection");
        let connector = &connection.connector;

        match connection.endpoint {
            IPCEndpoint::Parent => match header.kind {
                messages::Kind::SetPath => {
                    let message = messages::SetPath::decode(data, ancillary_data)?;
                    self.handle_set_path(message)?;
                }
                messages::Kind::GetPath => {
                    let message = messages::GetPath::decode(data, ancillary_data)?;
                    let path = self.handle_get_path(message);
                    let reply = messages::PathReply::new(path);
                    connector.send_message(reply)?;
                }
                messages::Kind::TransferMinidump => {
                    let message = messages::TransferMinidump::decode(data, ancillary_data)?;
                    let mut generator_lock = self.breakpad_server.generator();
                    let crash_report = {
                        if let Some(crash_report) =
                            generator_lock.retrieve_minidump_by_id(message.id)
                        {
                            Some(crash_report)
                        } else if let Some(pid) = self.find_pid(message.id) {
                            generator_lock.retrieve_minidump_by_pid(pid)
                        } else {
                            None
                        }
                    };

                    let reply = crash_report
                        .map_or(messages::MinidumpReply::new(OsString::new(), None), |cr| {
                            messages::MinidumpReply::new(cr.path, cr.error)
                        });

                    connector.send_message(reply)?;
                }
                messages::Kind::GenerateMinidump => {
                    let message = messages::GenerateMinidump::decode(data, ancillary_data)?;
                    let crash_report = self.find_connection(message.id).and_then(|connection| {
                        self.breakpad_server.generator().generate_minidump(
                            message.id,
                            connection.pid,
                            message.target_thread,
                        )
                    });

                    let reply = crash_report
                        .map_or(messages::MinidumpReply::new(OsString::new(), None), |cr| {
                            messages::MinidumpReply::new(cr.path, cr.error)
                        });

                    connector.send_message(reply)?;
                }
                messages::Kind::RegisterChildProcess => {
                    let message = messages::RegisterChildProcess::decode(data, ancillary_data)?;
                    self.register_child_process(message)?;
                }
                kind => {
                    bail!("Unexpected message {kind:?} from parent process");
                }
            },
            IPCEndpoint::Child => {
                bail!("Unexpected message {:?} from child process", header.kind);
            }
        };

        Ok(())
    }

    fn handle_set_path(&mut self, message: messages::SetPath) -> Result<()> {
        let mut generator = self.breakpad_server.generator();
        match message.path_type {
            PathType::CrashReports => {
                self.breakpad_server.set_path(&message.path)?;
                generator.set_minidump_path(&message.path);
            }
        }
        Ok(())
    }

    fn handle_get_path(&self, message: messages::GetPath) -> OsString {
        let generator = self.breakpad_server.generator();
        match message.path_type {
            PathType::CrashReports => generator.get_minidump_path(),
        }
    }

    fn register_child_process(&mut self, message: messages::RegisterChildProcess) -> Result<()> {
        let connector = IPCConnector::from_ancillary(message.ancillary_data)?;

        let reply = connector.recv_reply::<messages::ProcessRendezVous>()?;

        if !reply.dumpable {
            bail!("Child process {} is not dumpable", reply.id);
        }

        if reply.id != message.id {
            bail!(
                "Child process id {} does not match the one sent from the parent {}",
                reply.id,
                message.id
            );
        }

        self.breakpad_server.generator().register(&reply);
        let connector = Rc::new(connector);
        self.queue.add_connector(&connector);
        self.connections.insert(
            connector.key(),
            IPCConnection {
                connector,
                endpoint: IPCEndpoint::Child,
                id: message.id,
                pid: reply.child_pid,
            },
        );

        Ok(())
    }

    fn find_pid(&self, id: GeckoChildId) -> Option<Pid> {
        self.find_connection(id).map(|connection| connection.pid)
    }

    fn find_connection(&self, id: GeckoChildId) -> Option<&IPCConnection> {
        self.connections
            .values()
            .find(|connection| connection.id == id)
    }
}
