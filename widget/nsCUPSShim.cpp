/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "nsCUPSShim.h"

#include "mozilla/Logging.h"
#include "prlink.h"

mozilla::LazyLogModule gCupsLinkLog("CupsLink");

#define DEBUG_LOG(...) \
  MOZ_LOG(gCupsLinkLog, mozilla::LogLevel::Debug, (__VA_ARGS__))

// NSPR's library suffix support does not handle versioned sonames.
static const char gCUPSLibraryName[] = "libcups.so.2";

nsCUPSShim::nsCUPSShim() {
  mCupsLib = PR_LoadLibrary(gCUPSLibraryName);
  if (!mCupsLib) {
    DEBUG_LOG("CUPS library not found");
    return;
  }

  bool success = true;
  auto load = [&](const char* aName, Optional aOptional) {
    void* symbol = PR_FindSymbol(mCupsLib, aName);
    if (!symbol) {
      DEBUG_LOG("%s not found in CUPS library", aName);
      if (aOptional == Optional::No) {
        success = false;
      }
    }
    return symbol;
  };

#define CUPS_SHIM_LOAD(opt_, fn_) \
  fn_ = reinterpret_cast<decltype(fn_)>(load(#fn_, opt_));
  CUPS_SHIM_ALL_FUNCS(CUPS_SHIM_LOAD)
#undef CUPS_SHIM_LOAD

  if (!success) {
#ifndef MOZ_TSAN
    // With TSan, we cannot unload libcups once we have loaded it because
    // TSan does not support unloading libraries that are matched from its
    // suppression list. Hence we just keep the library loaded in TSan builds.
    PR_UnloadLibrary(mCupsLib);
#endif
    mCupsLib = nullptr;
  }
}
