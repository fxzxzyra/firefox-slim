/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "VRServiceHost.h"

#include "VRManager.h"
#include "VRPuppetCommandBuffer.h"
#include "mozilla/ClearOnShutdown.h"
#include "service/VRService.h"

namespace mozilla::gfx {
static StaticRefPtr<VRServiceHost> sVRServiceHostSingleton;

void VRServiceHost::Init() {
  MOZ_RELEASE_ASSERT(NS_IsMainThread());
  if (!sVRServiceHostSingleton) {
    sVRServiceHostSingleton = new VRServiceHost();
    ClearOnShutdown(&sVRServiceHostSingleton);
  }
}

VRServiceHost* VRServiceHost::Get() {
  MOZ_RELEASE_ASSERT(sVRServiceHostSingleton);
  return sVRServiceHostSingleton;
}

VRServiceHost::VRServiceHost() { MOZ_COUNT_CTOR(VRServiceHost); }

VRServiceHost::~VRServiceHost() {
  MOZ_RELEASE_ASSERT(NS_IsMainThread());
  MOZ_COUNT_DTOR(VRServiceHost);
}

void VRServiceHost::StartService() {
  if (mVRService) {
    mVRService->Start();
  }
}

void VRServiceHost::StopService() {
  if (mVRService) {
    mVRService->Stop();
  }
}

void VRServiceHost::Shutdown() {
  PuppetReset();
  StopService();
  mVRService = nullptr;
}

void VRServiceHost::Refresh() {
  if (mVRService) {
    mVRService->Refresh();
  }
}

void VRServiceHost::CreateService(VRSharedState& aSharedState) {
  MOZ_RELEASE_ASSERT(!mVRService);
  mVRService = VRService::Create(aSharedState);
}

void VRServiceHost::PuppetSubmit(const nsTArray<uint64_t>& aBuffer) {
  VRPuppetCommandBuffer::Get().Submit(aBuffer);
}

void VRServiceHost::PuppetReset() {
  if (!(NS_IsMainThread() &&
        PastShutdownPhase(ShutdownPhase::XPCOMShutdownFinal))) {
    VRPuppetCommandBuffer::Get().Reset();
  }
}

void VRServiceHost::CheckForPuppetCompletion() {
  if (VRPuppetCommandBuffer::Get().HasEnded()) {
    VRManager::Get()->NotifyPuppetComplete();
  }
}
}  // namespace mozilla::gfx
