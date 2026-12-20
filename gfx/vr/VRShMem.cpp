/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "VRShMem.h"

#include <unistd.h>  // for ::sleep

#include <cstring>

#include "mozilla/Assertions.h"

using namespace mozilla::gfx;

namespace {
void YieldThread() { ::sleep(0); }
}  // anonymous namespace

VRShMem::VRShMem()
    : mOwnedShmem(mozilla::MakeUnique<VRExternalShmem>()),
      mExternalShmem(mOwnedShmem.get()) {
  ClearShMem();
}

VRShMem::VRShMem(volatile VRExternalShmem* aShmem) : mExternalShmem(aShmem) {
  MOZ_RELEASE_ASSERT(aShmem);
}

volatile VRExternalShmem* VRShMem::GetExternalShmem() const {
  return mExternalShmem;
}

bool VRShMem::IsDisplayStateShutdown() const {
  return mExternalShmem->state.displayState.shutdown;
}

void VRShMem::ClearShMem() {
  // The service reader retains its last consumed generation across restarts.
  const auto browserGeneration = mExternalShmem->geckoGenerationB;
  mExternalShmem->Clear();
  mExternalShmem->geckoGenerationA = browserGeneration;
  mExternalShmem->geckoGenerationB = browserGeneration;
  mBrowserGeneration = 0;
}

void VRShMem::PushBrowserState(const VRBrowserState& aBrowserState) {
  mExternalShmem->geckoGenerationA = mExternalShmem->geckoGenerationA + 1;
  memcpy((void*)&(mExternalShmem->geckoState), (void*)&aBrowserState,
         sizeof(VRBrowserState));
  mExternalShmem->geckoGenerationB = mExternalShmem->geckoGenerationB + 1;
}

void VRShMem::PullBrowserState(mozilla::gfx::VRBrowserState& aState) {
  // Copying the browser state from the shmem is non-blocking
  // on x86/x64 architectures.  Arm requires a mutex that is
  // locked for the duration of the memcpy to and from shmem on
  // both sides.
  // On x86/x64 It is fallable -- If a dirty copy is detected by
  // a mismatch of geckoGenerationA and geckoGenerationB,
  // the copy is discarded and will not replace the last known
  // browser state.

  VRExternalShmem tmp;
  if (mExternalShmem->geckoGenerationA != mBrowserGeneration) {
    // TODO - (void *) cast removes volatile semantics.
    // The memcpy is not likely to be optimized out, but is theoretically
    // possible.  Suggest refactoring to either explicitly enforce memory
    // order or to use locks.
    memcpy(&tmp, (void*)mExternalShmem, sizeof(VRExternalShmem));
    if (tmp.geckoGenerationA == tmp.geckoGenerationB &&
        tmp.geckoGenerationA != 0) {
      memcpy(&aState, &tmp.geckoState, sizeof(VRBrowserState));
      mBrowserGeneration = tmp.geckoGenerationA;
    }
  }
}

void VRShMem::PushSystemState(const mozilla::gfx::VRSystemState& aState) {
  // Copying the VR service state to the shmem is atomic, infallable,
  // and non-blocking on x86/x64 architectures.  Arm requires a mutex
  // that is locked for the duration of the memcpy to and from shmem on
  // both sides.

  mExternalShmem->generationA = mExternalShmem->generationA + 1;
  memcpy((void*)&mExternalShmem->state, &aState, sizeof(VRSystemState));
  mExternalShmem->generationB = mExternalShmem->generationB + 1;
}

void VRShMem::PullSystemState(
    VRDisplayState& aDisplayState, VRHMDSensorState& aSensorState,
    std::array<VRControllerState, kVRControllerMaxCount>* const
        aControllerState,
    bool& aEnumerationCompleted,
    const std::function<bool()>& aWaitCondition /* = nullptr */) {
  while (true) {
    VRExternalShmem tmp;
    memcpy(&tmp, (void*)mExternalShmem, sizeof(VRExternalShmem));
    const bool isCleanCopy =
        tmp.generationA == tmp.generationB && tmp.generationA != 0;
    if (isCleanCopy) {
      memcpy(&aDisplayState, &tmp.state.displayState, sizeof(VRDisplayState));
      memcpy(&aSensorState, &tmp.state.sensorState, sizeof(VRHMDSensorState));
      *aControllerState = tmp.state.controllerState;
      aEnumerationCompleted = tmp.state.enumerationCompleted;
      if (!aWaitCondition || aWaitCondition()) {
        return;
      }
    } else if (!aWaitCondition) {
      return;
    }
    YieldThread();
  }
}
