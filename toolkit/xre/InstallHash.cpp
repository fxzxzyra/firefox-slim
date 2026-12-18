/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "InstallHash.h"

#include <cinttypes>

#include "city.h"
#include "nsPrintfCString.h"
#include "nsPromiseFlatString.h"

namespace mozilla {

nsCString GetInstallHash(const nsAString& aInstallPath) {
  const auto& installPath = PromiseFlatString(aInstallPath);
  const uint64_t hash =
      CityHash64(reinterpret_cast<const char*>(installPath.get()),
                 installPath.Length() * sizeof(char16_t));
  return nsPrintfCString("%" PRIX64, hash);
}

}  // namespace mozilla
