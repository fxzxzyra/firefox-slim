/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "mozilla/BaseProfilerUtils.h"

#if !defined(__wasi__)
#  include <sys/syscall.h>
#  include <unistd.h>
#endif

namespace mozilla::baseprofiler {

#if defined(__wasi__)

// WASI is single-process and single-thread for now.

BaseProfilerProcessId profiler_current_process_id() {
  return BaseProfilerProcessId::FromNativeId(1u);
}

BaseProfilerThreadId profiler_current_thread_id() {
  return BaseProfilerThreadId::FromNativeId(1u);
}

#else

BaseProfilerProcessId profiler_current_process_id() {
  return BaseProfilerProcessId::FromNativeId(getpid());
}

BaseProfilerThreadId profiler_current_thread_id() {
  static thread_local pid_t tid;
  if (!tid) {
    // glibc doesn't provide a wrapper for gettid() until 2.30
    tid = static_cast<pid_t>(syscall(SYS_gettid));
  }
  return BaseProfilerThreadId::FromNativeId(tid);
}

#endif

static BaseProfilerThreadId scBaseProfilerMainThreadId{};

void profiler_init_main_thread_id() {
  if (!scBaseProfilerMainThreadId.IsSpecified()) {
    scBaseProfilerMainThreadId = profiler_current_thread_id();
  }
}

BaseProfilerThreadId profiler_main_thread_id() {
  return scBaseProfilerMainThreadId;
}

bool profiler_is_main_thread() {
  return profiler_current_thread_id() == scBaseProfilerMainThreadId;
}

}  // namespace mozilla::baseprofiler
