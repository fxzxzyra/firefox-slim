/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef PStunAddrsParams_h
#define PStunAddrsParams_h

#include "mozilla/Maybe.h"
#include "nsString.h"
#include "nsTArray.h"
#include "transport/nricestunaddr.h"

namespace mozilla::net {

using NrIceStunAddrArray = nsTArray<NrIceStunAddr>;
using MaybeNsCString = Maybe<nsCString>;

}  // namespace mozilla::net

#endif  // PStunAddrsParams_h
