/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef GFX_VR_VRSHAREDSTATE_H
#define GFX_VR_VRSHAREDSTATE_H

#include "moz_external_vr.h"
#include "mozilla/Mutex.h"

namespace mozilla::gfx {

class VRSharedState final {
 public:
  void Reset() {
    MutexAutoLock lock(mMutex);
    mBrowserState = {};
    mSystemState = {};
    mBrowserStatePending = false;
    mHasSystemState = false;
  }

  void PushBrowserState(const VRBrowserState& aState) {
    MutexAutoLock lock(mMutex);
    mBrowserState = aState;
    mBrowserStatePending = true;
  }

  void PullBrowserState(VRBrowserState& aState) {
    MutexAutoLock lock(mMutex);
    if (mBrowserStatePending) {
      aState = mBrowserState;
      mBrowserStatePending = false;
    }
  }

  void PushSystemState(const VRSystemState& aState) {
    MutexAutoLock lock(mMutex);
    mSystemState = aState;
    mHasSystemState = true;
  }

  void PullSystemState(
      VRDisplayState& aDisplay, VRHMDSensorState& aSensor,
      std::array<VRControllerState, kVRControllerMaxCount>& aControllers,
      bool& aEnumerationCompleted) {
    MutexAutoLock lock(mMutex);
    if (mHasSystemState) {
      aDisplay = mSystemState.displayState;
      aSensor = mSystemState.sensorState;
      aControllers = mSystemState.controllerState;
      aEnumerationCompleted = mSystemState.enumerationCompleted;
    }
  }

  bool IsDisplayStateShutdown() {
    MutexAutoLock lock(mMutex);
    return mSystemState.displayState.shutdown;
  }

 private:
  Mutex mMutex{"VRSharedState"};
  VRBrowserState mBrowserState MOZ_GUARDED_BY(mMutex) = {};
  VRSystemState mSystemState MOZ_GUARDED_BY(mMutex) = {};
  bool mBrowserStatePending MOZ_GUARDED_BY(mMutex) = false;
  bool mHasSystemState MOZ_GUARDED_BY(mMutex) = false;
};

}  // namespace mozilla::gfx

#endif  // GFX_VR_VRSHAREDSTATE_H
