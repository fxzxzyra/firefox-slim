/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef TOOLS_PROFILERCPUFREQ_H_
#define TOOLS_PROFILERCPUFREQ_H_

#include "mozilla/UniquePtrExtensions.h"
#include "mozilla/Vector.h"

#include <cstdint>

class ProfilerCPUFreq {
 public:
  ProfilerCPUFreq();
  void Sample();

 private:
  struct Counter {
    mozilla::UniqueFileHandle mFile;
    uint32_t mSpeedMHz = 0;
    uint32_t ReadSpeedMHz() const;
  };

  mozilla::Vector<Counter> mCounters;
  bool mHasSample = false;
};

#endif /* ndef TOOLS_PROFILERCPUFREQ_H_ */
