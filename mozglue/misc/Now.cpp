/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "Now.h"

#include <time.h>

namespace mozilla {

static Maybe<uint64_t> ClockMilliseconds(clockid_t aClock) {
  timespec ts;
  if (clock_gettime(aClock, &ts)) {
    return Nothing();
  }
  return Some(uint64_t(ts.tv_sec) * 1000 + ts.tv_nsec / 1000000);
}

Maybe<uint64_t> NowExcludingSuspendMs() {
  return ClockMilliseconds(CLOCK_MONOTONIC);
}

Maybe<uint64_t> NowIncludingSuspendMs() {
#ifdef CLOCK_BOOTTIME
  return ClockMilliseconds(CLOCK_BOOTTIME);
#else
  return Nothing();
#endif
}

}  // namespace mozilla
