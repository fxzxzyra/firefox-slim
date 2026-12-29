/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "vm/Time.h"

#include "mozilla/Assertions.h"

#include <time.h>

int64_t js::PRMJ_Now() {
  // `std::timespec_get(..., TIME_UTC)` is available since C++17, but it's
  // slightly slower than `clock_gettime(CLOCK_REALTIME, ...)`, so prefer the
  // latter.

  timespec ts;
  MOZ_ALWAYS_TRUE(clock_gettime(CLOCK_REALTIME, &ts) == 0);

  return int64_t(ts.tv_sec) * PRMJ_USEC_PER_SEC +
         int64_t(ts.tv_nsec / PRMJ_NSEC_PER_USEC);
}
