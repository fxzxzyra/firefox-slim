/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "UnderrunHandler.h"

#include "mozilla/Atomics.h"
#include "mozilla/Sprintf.h"

#include <cerrno>
#include <csignal>
#include <cstring>

#include "audio_thread_priority.h"
#include "nsDebug.h"

namespace mozilla {

static Atomic<bool, MemoryOrdering::ReleaseAcquire> gRealtimeLimitReached;

static void UnderrunHandler(int) { gRealtimeLimitReached = true; }

bool SoftRealTimeLimitReached() { return gRealtimeLimitReached; }

void InstallSoftRealTimeLimitHandler() {
  struct sigaction action{}, previous;

  action.sa_handler = UnderrunHandler;
  sigemptyset(&action.sa_mask);

  int rv = sigaction(SIGXCPU, &action, &previous);
  if (rv != 0) {
    char buf[256];
    SprintfLiteral(buf, "sigaction(SIGXCPU, ...): %s", strerror(errno));
    NS_WARNING(buf);
    return;
  }

  const bool installed = !(previous.sa_flags & SA_SIGINFO) &&
                         previous.sa_handler == UnderrunHandler;
  MOZ_ASSERT(!installed, "Only install the SIGXCPU handler once per process.");

  const bool hasHandler = (previous.sa_flags & SA_SIGINFO)
                              ? previous.sa_sigaction != nullptr
                              : previous.sa_handler != SIG_DFL;
  if (hasHandler && !installed) {
    NS_WARNING(
        "SIGXCPU handler was already set by something else, dropping real-time "
        "priority.");
    rv = sigaction(SIGXCPU, &previous, nullptr);
    if (rv != 0) {
      NS_WARNING("Could not restore previous handler for SIGXCPU.");
    }
    gRealtimeLimitReached = true;
    return;
  }

  gRealtimeLimitReached = false;
}

void DemoteThreadFromRealTime() {
  atp_thread_info* info = atp_get_current_thread_info();
  if (!info) {
    NS_WARNING("Could not get current thread info when demoting thread.");
    return;
  }
  const int rv = atp_demote_thread_from_real_time(info);
  atp_free_thread_info(info);
  if (rv) {
    NS_WARNING("Could not demote thread from real-time.");
    return;
  }
  gRealtimeLimitReached = false;
}

}  // namespace mozilla
