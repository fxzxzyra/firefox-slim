/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef PollableEvent_h_
#define PollableEvent_h_

#include "mozilla/TimeStamp.h"

struct PRFileDesc;

namespace mozilla {
namespace net {

// class must be called locked
class PollableEvent {
 public:
  PollableEvent();
  ~PollableEvent();

  // Signal/Clear return false only if they fail
  bool Signal(bool aForce = false);
  bool Clear();
  bool Valid() const { return mWriteFD && mReadFD; }

  // Track the first pending wakeup. Exclude time spent processing queued
  // events before entering poll() from the signalling timeout.
  void AdjustFirstSignalTimestamp();
  // A failed write or a pipe that stays unreadable needs repair.
  bool IsSignallingAlive(TimeDuration const& timeout);

  PRFileDesc* PollableFD() { return mReadFD; }

 private:
  void MarkFirstSignalTimestamp();

  PRFileDesc* mWriteFD{nullptr};
  PRFileDesc* mReadFD{nullptr};
  bool mSignaled{false};
  bool mWriteFailed{false};
  // Adjust only once between calls to Clear().
  bool mSignalTimestampAdjusted{false};
  // Timestamp of the first call to Signal() (or time we enter poll())
  // that happened after the last Clear() call
  TimeStamp mFirstSignalAfterClear;
};

}  // namespace net
}  // namespace mozilla

#endif
