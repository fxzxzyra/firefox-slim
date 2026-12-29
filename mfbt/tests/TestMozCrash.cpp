/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <signal.h>
#include <sys/wait.h>
#include <unistd.h>

#include "mozilla/Assertions.h"

static void CheckCrashReason(int) { _exit(gMozCrashReason ? 0 : 1); }

int main() {
  if (gMozCrashReason) {
    fprintf(stderr, "gMozCrashReason unexpectedly starts set to %s.\n",
            gMozCrashReason);
    return 1;
  }

  pid_t child = fork();
  if (child == -1) {
    perror("fork");
    return 1;
  }
  if (child == 0) {
    struct sigaction sa = {};
    sa.sa_handler = CheckCrashReason;
    sigemptyset(&sa.sa_mask);
    if (sigaction(SIGSEGV, &sa, nullptr) == -1) {
      perror("sigaction");
      _exit(1);
    }
    // Check that MFBT records the reason before raising SIGSEGV.
    mozilla::detail::InvalidArrayIndex_CRASH(2, 2);
  }

  int status;
  if (waitpid(child, &status, 0) != child) {
    perror("waitpid");
    return 1;
  }
  if (!WIFEXITED(status) || WEXITSTATUS(status) != 0) {
    fprintf(stderr, "Unexpected crash test child status: %d\n", status);
    return 1;
  }
  return 0;
}
