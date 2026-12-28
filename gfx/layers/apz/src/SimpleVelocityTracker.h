/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_layers_SimpleVelocityTracker_h
#define mozilla_layers_SimpleVelocityTracker_h

#include <utility>

#include "Units.h"
#include "mozilla/Maybe.h"
#include "mozilla/TimeStamp.h"
#include "nsTArray.h"

namespace mozilla {
namespace layers {

class Axis;

class SimpleVelocityTracker final {
 public:
  explicit SimpleVelocityTracker(Axis& aAxis);
  void StartTracking(ParentLayerCoord aPos, TimeStamp aTimestamp);
  Maybe<float> AddPosition(ParentLayerCoord aPos, TimeStamp aTimestamp);
  Maybe<float> ComputeVelocity(TimeStamp aTimestamp);
  void Clear();

 private:
  void AddVelocityToQueue(TimeStamp aTimestamp, float aVelocity);
  float ApplyFlingCurveToVelocity(float aVelocity) const;

  Axis& mAxis;

  // A queue of (timestamp, velocity) pairs; these are the historical
  // velocities at the given timestamps. Velocities are in screen pixels per ms.
  // This member can only be accessed on the controller/UI thread.
  nsTArray<std::pair<TimeStamp, float>> mVelocityQueue;

  // mVelocitySampleTime and mVelocitySamplePos are the time and position
  // used in the last velocity sampling. They get updated when a new sample is
  // taken (which may not happen on every input event, if the time delta is too
  // small).
  TimeStamp mVelocitySampleTime;
  ParentLayerCoord mVelocitySamplePos;
};

}  // namespace layers
}  // namespace mozilla

#endif
