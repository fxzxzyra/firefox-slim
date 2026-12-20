/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef GFX_VR_VRSHMEM_H
#define GFX_VR_VRSHMEM_H

// State shared by the VR manager and its service thread.

#include <functional>

#include "moz_external_vr.h"
#include "mozilla/UniquePtr.h"

namespace mozilla {
namespace gfx {
class VRShMem final {
 public:
  VRShMem();
  explicit VRShMem(volatile VRExternalShmem* aShmem);
  ~VRShMem() = default;

  void ClearShMem();
  void PushBrowserState(const VRBrowserState& aBrowserState);
  void PullBrowserState(mozilla::gfx::VRBrowserState& aState);

  void PushSystemState(const mozilla::gfx::VRSystemState& aState);
  void PullSystemState(VRDisplayState& aDisplayState,
                       VRHMDSensorState& aSensorState,
                       std::array<VRControllerState, kVRControllerMaxCount>*,
                       bool& aEnumerationCompleted,
                       const std::function<bool()>& aWaitCondition = nullptr);

  volatile VRExternalShmem* GetExternalShmem() const;
  bool IsDisplayStateShutdown() const;

 private:
  mozilla::UniquePtr<VRExternalShmem> mOwnedShmem;
  volatile VRExternalShmem* const mExternalShmem;

  int64_t mBrowserGeneration = 0;
};
}  // namespace gfx
}  // namespace mozilla

#endif
