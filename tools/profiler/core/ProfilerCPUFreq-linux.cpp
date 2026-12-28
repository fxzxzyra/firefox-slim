/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ProfilerCPUFreq.h"
#include "nsThreadUtils.h"

#include <charconv>
#include <cstdio>
#include <fcntl.h>
#include <unistd.h>

ProfilerCPUFreq::ProfilerCPUFreq() {
  if (!mCounters.resize(mozilla::GetNumberOfProcessors())) {
    return;
  }

  for (size_t i = 0; i < mCounters.length(); ++i) {
    char path[96];
    int length =
        snprintf(path, sizeof(path),
                 "/sys/devices/system/cpu/cpu%zu/cpufreq/scaling_cur_freq", i);
    if (length > 0 && size_t(length) < sizeof(path)) {
      int fd = open(path, O_RDONLY | O_CLOEXEC);
      // UniqueFileHandle reserves the standard stream descriptors.
      if (fd >= 0 && fd <= STDERR_FILENO) {
        int duplicate = fcntl(fd, F_DUPFD_CLOEXEC, STDERR_FILENO + 1);
        close(fd);
        fd = duplicate;
      }
      mCounters[i].mFile.reset(fd);
    }
  }
}

uint32_t ProfilerCPUFreq::Counter::ReadSpeedMHz() const {
  // Some systems do not expose cpufreq. Keep a marker for each logical CPU.
  if (!mFile) {
    return 0;
  }

  char buf[32];
  ssize_t length = pread(mFile.get(), buf, sizeof(buf), 0);
  if (length <= 0) {
    return 0;
  }

  uint32_t kHz;
  auto [end, error] = std::from_chars(buf, buf + length, kHz);
  if (error != std::errc{} || (end != buf + length && *end != '\n')) {
    return 0;
  }

  // Truncate to 10 MHz to suppress small variations.
  return (kHz / 10000) * 10;
}
