/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef TOOLS_POWERCOUNTERS_H_
#define TOOLS_POWERCOUNTERS_H_

#include "mozilla/ProfilerPlatformMacros.h"
#if defined(GP_PLAT_amd64_linux)

#  include "mozilla/ProfilerCounts.h"
#  include "mozilla/UniquePtr.h"
#  include "mozilla/Vector.h"

class PowerCounters {
 public:
  explicit PowerCounters();
  ~PowerCounters() = default;

  using CountVector = mozilla::Vector<mozilla::UniquePtr<BaseProfilerCount>, 4>;
  const CountVector& GetCounters() { return mCounters; }

 private:
  CountVector mCounters;
};

#endif  // GP_PLAT_amd64_linux

#endif /* ndef TOOLS_POWERCOUNTERS_H_ */
