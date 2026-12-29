/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef GFX_VR_SERVICE_VRSERVICE_H
#define GFX_VR_SERVICE_VRSERVICE_H

#include "moz_external_vr.h"
#include "mozilla/Atomics.h"
#include "mozilla/TimeStamp.h"
#include "mozilla/UniquePtr.h"
#include "nsCOMPtr.h"

class nsIThread;
namespace mozilla {
class BackgroundHangMonitor;
namespace gfx {

class VRSession;
class VRSharedState;

static const int kVRFrameTimingHistoryDepth = 100;

class VRService {
 public:
  NS_INLINE_DECL_THREADSAFE_REFCOUNTING(VRService)
  static already_AddRefed<VRService> Create(VRSharedState& aSharedState);

  void Refresh();
  void Start();
  void Stop();

 private:
  explicit VRService(VRSharedState& aSharedState);
  ~VRService();

  VRSystemState mSystemState;
  VRBrowserState mBrowserState;

  UniquePtr<VRSession> mSession;
  nsCOMPtr<nsIThread> mServiceThread;
  // Only ever accessed on the service thread.
  UniquePtr<mozilla::BackgroundHangMonitor> mBackgroundHangMonitor;

  Atomic<bool> mShutdownRequested;

  // The manager owns the state and outlives this service.
  VRSharedState& mSharedState;
  VRHapticState mLastHapticState[kVRHapticsMaxCount];
  TimeStamp mFrameStartTime[kVRFrameTimingHistoryDepth];

  bool IsInServiceThread();
  void UpdateHaptics();

  /**
   * The VR Service thread is a state machine that always has one
   * task queued depending on the state.
   *
   * VR Service thread state task functions:
   */
  void ServiceInitialize();
  void ServiceShutdown();
  void ServiceWaitForImmersive();
  void ServiceImmersiveMode();
};

}  // namespace gfx
}  // namespace mozilla

#endif  // GFX_VR_SERVICE_VRSERVICE_H
