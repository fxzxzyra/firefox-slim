/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef ProfilerThreadCpuClock_h
#define ProfilerThreadCpuClock_h

#include "mozilla/ProfilerUtils.h"
#include "mozilla/ProfilerPlatformMacros.h"

#include "mozilla/Maybe.h"
#include <time.h>

namespace mozilla::profiler {

class ThreadCpuClock {
 public:
  explicit ThreadCpuClock(ProfilerThreadId aThreadId);
  bool IsAvailable() const { return mClockId.isSome(); }

  // A clock can become unreadable after the thread exits.
  [[nodiscard]] Maybe<uint64_t> ReadInNs() const;

 private:
  Maybe<clockid_t> mClockId;
};

}  // namespace mozilla::profiler

#endif  // ProfilerThreadCpuClock_h
