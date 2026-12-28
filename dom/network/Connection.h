/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_dom_network_Connection_h
#define mozilla_dom_network_Connection_h

#include "mozilla/DOMEventTargetHelper.h"
#include "mozilla/dom/NetworkInformationBinding.h"
#include "nsCycleCollectionParticipant.h"

namespace mozilla::dom::network {

class Connection final : public DOMEventTargetHelper {
 public:
  NS_DECL_ISUPPORTS_INHERITED

  Connection(nsPIDOMWindowInner* aWindow, bool aShouldResistFingerprinting);

  JSObject* WrapObject(JSContext* aCx,
                       JS::Handle<JSObject*> aGivenProto) override;

  ConnectionType Type() const { return mType; }
  IMPL_EVENT_HANDLER(typechange)

 private:
  ~Connection() override = default;

  const ConnectionType mType;
};

}  // namespace mozilla::dom::network

#endif  // mozilla_dom_network_Connection_h
