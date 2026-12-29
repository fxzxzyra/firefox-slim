/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Cargo resolves this package for Windows targets, but Linux never builds it.
compile_error!("The windows crate is not available");
