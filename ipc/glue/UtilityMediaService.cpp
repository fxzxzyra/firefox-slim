/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "mozilla/ProcInfo.h"
#include "mozilla/ipc/UtilityMediaService.h"
#include "mozilla/dom/BindingUtils.h"
#include "mozilla/ipc/UtilityProcessChild.h"

namespace mozilla::ipc {

UtilityActorName GetAudioActorName(const SandboxingKind aSandbox) {
  if (aSandbox != GENERIC_UTILITY) {
    MOZ_CRASH("Unexpected mSandbox for GetActorName()");
  }
  return UtilityActorName::AudioDecoder_Generic;
}

nsCString GetChildAudioActorName() {
  RefPtr<ipc::UtilityProcessChild> s = ipc::UtilityProcessChild::Get();
  MOZ_ASSERT(s, "Has UtilityProcessChild");
  return dom::GetEnumString(GetAudioActorName(s->mSandbox));
}

}  // namespace mozilla::ipc
