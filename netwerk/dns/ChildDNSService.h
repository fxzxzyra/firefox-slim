/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_net_ChildDNSService_h
#define mozilla_net_ChildDNSService_h

#include "DNSRequestChild.h"
#include "DNSServiceBase.h"
#include "mozilla/Attributes.h"
#include "mozilla/Mutex.h"
#include "nsClassHashtable.h"
#include "nsHashKeys.h"
#include "nsPIDNSService.h"

namespace mozilla {
namespace net {

class ChildDNSService final : public DNSServiceBase, public nsPIDNSService {
 public:
  // AsyncResolve (and CancelAsyncResolve) can be called off-main
  NS_DECL_ISUPPORTS_INHERITED
  NS_DECL_NSPIDNSSERVICE
  NS_DECL_NSIDNSSERVICE
  NS_DECL_NSIOBSERVER

  ChildDNSService();

  static already_AddRefed<ChildDNSService> GetSingleton();

  void NotifyRequestDone(DNSRequestSender* aDnsRequest);


 private:
  virtual ~ChildDNSService() = default;

  void MOZ_ALWAYS_INLINE GetDNSRecordHashKey(
      const nsACString& aHost, int32_t aPort, uint16_t aType,
      const OriginAttributes& aOriginAttributes,
      nsIDNSService::DNSFlags aFlags, uintptr_t aListenerAddr,
      nsACString& aHashKey);
  nsresult AsyncResolveInternal(const nsACString& hostname, uint16_t type,
                                nsIDNSService::DNSFlags flags,
                                int32_t aPort,
                                nsIDNSListener* listener,
                                nsIEventTarget* target_,
                                const OriginAttributes& aOriginAttributes,
                                nsICancelable** result);
  nsresult CancelAsyncResolveInternal(
      const nsACString& aHostname, uint16_t aType,
      nsIDNSService::DNSFlags aFlags, int32_t aPort,
      nsIDNSListener* aListener, nsresult aReason,
      const OriginAttributes& aOriginAttributes);

  // We need to remember pending dns requests to be able to cancel them.
  nsClassHashtable<nsCStringHashKey, nsTArray<RefPtr<DNSRequestSender>>>
      mPendingRequests MOZ_GUARDED_BY(mPendingRequestsLock);
  Mutex mPendingRequestsLock{"DNSPendingRequestsLock"};


};

}  // namespace net
}  // namespace mozilla

#endif  // mozilla_net_ChildDNSService_h
