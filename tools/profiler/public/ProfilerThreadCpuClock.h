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
  ~ThreadCpuClock();
  // Clock Id for this profiled thread. `Nothing` if `pthread_getcpuclockid`
  // failed (e.g., if the system doesn't support per-thread clocks).
  Maybe<clockid_t> GetClockId() const { return mClockId; }

 private:
  Maybe<clockid_t> mClockId;
};

/**
 * Return the number of nanoseconds of CPU time used since thread start.
 *
 * @return true on success.
 */
bool GetCpuTimeSinceThreadStartInNs(uint64_t* aResult,
                                    const ThreadCpuClock& aCpuClock);

}  // namespace mozilla::profiler

#endif  // ProfilerThreadCpuClock_h
