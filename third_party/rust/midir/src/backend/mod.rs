// This module is not public

// TODO: improve feature selection (make sure that there is always exactly one implementation, or enable dynamic backend selection)
// TODO: allow to disable build dependency on ALSA

#[cfg(not(feature = "jack"))]
mod alsa;
#[cfg(not(feature = "jack"))]
pub use self::alsa::*;

#[cfg(feature = "jack")]
mod jack;
#[cfg(feature = "jack")]
pub use self::jack::*;
