//! Networking primitives.
//!
//! The types provided in this module are non-blocking by default and are
//! designed to be portable across all supported Mio platforms. As long as the
//! [portability guidelines] are followed, the behavior should be identical no
//! matter the target platform.
//!
//! [portability guidelines]: ../struct.Poll.html#portability
//!
//! # Notes
//!
//! When using a datagram based socket, i.e. [`UdpSocket`] or [`UnixDatagram`],
//! it's only possible to receive a packet once. This means that if you provide a
//! buffer that is too small you won't be able to receive the data anymore. How
//! Linux fills the buffer and returns the number of bytes written. A result
//! equal to the buffer size may indicate a truncated packet. Always receive
//! into a buffer large enough for the expected datagram.

mod tcp;
pub use self::tcp::{TcpListener, TcpStream};

mod udp;

pub use self::udp::UdpSocket;

mod uds;

pub use self::uds::{UnixDatagram, UnixListener, UnixStream};
