/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_InstallHash_h
#define mozilla_InstallHash_h

#include "nsStringFwd.h"

namespace mozilla {

nsCString GetInstallHash(const nsAString& aInstallPath);

}  // namespace mozilla

#endif  // mozilla_InstallHash_h
