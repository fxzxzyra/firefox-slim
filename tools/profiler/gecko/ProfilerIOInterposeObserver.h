/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef PROFILERIOINTERPOSEOBSERVER_H
#define PROFILERIOINTERPOSEOBSERVER_H

#include "mozilla/IOInterposer.h"

namespace mozilla {

/**
 * This class is the observer that calls into the profiler whenever
 * observed file I/O occurs.
 */
class ProfilerIOInterposeObserver final : public IOInterposeObserver {
 public:
  static ProfilerIOInterposeObserver& GetInstance();

  virtual void Observe(Observation& aObservation) override;

 private:
  ProfilerIOInterposeObserver() = default;
  virtual ~ProfilerIOInterposeObserver() = default;
};

}  // namespace mozilla

#endif  // PROFILERIOINTERPOSEOBSERVER_H
