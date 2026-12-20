/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef GFX_VR_SERVICE_HOST_H
#define GFX_VR_SERVICE_HOST_H

#include <cstdint>
#include "mozilla/RefPtr.h"
#include "nsISupportsImpl.h"
#include "nsTArray.h"

namespace mozilla::gfx {
struct VRExternalShmem;
class VRService;

class VRServiceHost {
  NS_INLINE_DECL_THREADSAFE_REFCOUNTING(VRServiceHost)
 public:
  static void Init();
  static VRServiceHost* Get();

  void Refresh();
  void StartService();
  void StopService();
  void Shutdown();
  void CreateService(volatile VRExternalShmem* aShmem);
  void CheckForPuppetCompletion();
  void PuppetSubmit(const nsTArray<uint64_t>& aBuffer);
  void PuppetReset();

 private:
  VRServiceHost();
  ~VRServiceHost();
  RefPtr<VRService> mVRService;
};
}  // namespace mozilla::gfx

#endif  // GFX_VR_SERVICE_HOST_H
