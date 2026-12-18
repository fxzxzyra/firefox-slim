/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use crate::messages::Header;

pub enum IPCEvent {
    Message(IPCConnectorKey, Header, Vec<u8>, Vec<AncillaryData>),
    Disconnect(IPCConnectorKey),
}

pub use unix::{
    AncillaryData, IPCConnector, IPCConnectorKey, RawIPCConnector, CONNECTOR_ANCILLARY_DATA_LEN,
};

pub(crate) mod unix;
