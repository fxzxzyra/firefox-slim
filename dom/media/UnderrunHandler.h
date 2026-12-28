/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef MOZILLA_UNDERRUNHANDLER_H_
#define MOZILLA_UNDERRUNHANDLER_H_

namespace mozilla {

// Install the process-wide SIGXCPU handler. If another handler is already
// installed, restore it and request demotion instead.
void InstallSoftRealTimeLimitHandler();

// Audio callbacks can check the limit from any thread.
bool SoftRealTimeLimitReached();

// Return the calling thread to normal scheduling.
void DemoteThreadFromRealTime();

}  // namespace mozilla

#endif  // MOZILLA_UNDERRUNHANDLER_H_
