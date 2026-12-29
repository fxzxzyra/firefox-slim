/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "nsProxyInfo.h"

#include "nsCOMPtr.h"
#include "nsIProtocolProxyService.h"

namespace mozilla {
namespace net {

// Yes, we support QI to nsProxyInfo
NS_IMPL_ISUPPORTS(nsProxyInfo, nsProxyInfo, nsIProxyInfo)

// These pointers are declared in nsProtocolProxyService.cpp and
// comparison of mType by string pointer is valid within necko
extern const char kProxyType_HTTP[];
extern const char kProxyType_HTTPS[];
extern const char kProxyType_SOCKS[];
extern const char kProxyType_SOCKS4[];
extern const char kProxyType_DIRECT[];
extern const char kProxyType_MASQUE[];

// Copy one hop. CloneChain owns the links between copies.
nsProxyInfo::nsProxyInfo(const nsProxyInfo& aOther)
    : mType(aOther.mType),
      mHost(aOther.mHost),
      mUsername(aOther.mUsername),
      mPassword(aOther.mPassword),
      mProxyAuthorizationHeader(aOther.mProxyAuthorizationHeader),
      mConnectionIsolationKey(aOther.mConnectionIsolationKey),
      mSourceId(aOther.mSourceId),
      mMasqueTemplate(aOther.mMasqueTemplate),
      mPort(aOther.mPort),
      mFlags(aOther.mFlags),
      mResolveFlags(static_cast<uint32_t>(aOther.mResolveFlags)),
      mTimeout(aOther.mTimeout),
      mHasSystemCredentials(aOther.mHasSystemCredentials) {}

NS_IMETHODIMP
nsProxyInfo::GetHost(nsACString& result) {
  result = mHost;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetPort(int32_t* result) {
  *result = mPort;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetType(nsACString& result) {
  result = mType;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetFlags(uint32_t* result) {
  *result = mFlags;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetResolveFlags(uint32_t* result) {
  *result = mResolveFlags;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetUsername(nsACString& result) {
  if (mHasSystemCredentials) {
    result.Truncate();
  } else {
    result = mUsername;
  }
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetPassword(nsACString& result) {
  if (mHasSystemCredentials) {
    result.Truncate();
  } else {
    result = mPassword;
  }
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetProxyAuthorizationHeader(nsACString& result) {
  result = mProxyAuthorizationHeader;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetConnectionIsolationKey(nsACString& result) {
  result = mConnectionIsolationKey;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetFailoverTimeout(uint32_t* result) {
  *result = mTimeout;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetFailoverProxy(nsIProxyInfo** result) {
  NS_IF_ADDREF(*result = mNext);
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::SetFailoverProxy(nsIProxyInfo* proxy) {
  nsCOMPtr<nsProxyInfo> pi = do_QueryInterface(proxy);
  NS_ENSURE_ARG(pi);

  pi.swap(mNext);
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetSourceId(nsACString& result) {
  result = mSourceId;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::SetSourceId(const nsACString& sourceId) {
  mSourceId = sourceId;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::SetMasqueTemplate(const nsACString& aMasqueTemplate) {
  mMasqueTemplate = aMasqueTemplate;
  return NS_OK;
}

NS_IMETHODIMP
nsProxyInfo::GetMasqueTemplate(nsACString& aMasqueTemplate) {
  aMasqueTemplate = mMasqueTemplate;
  return NS_OK;
}

bool nsProxyInfo::IsDirect() {
  if (!mType) return true;
  return mType == kProxyType_DIRECT;
}

bool nsProxyInfo::IsHTTP() { return mType == kProxyType_HTTP; }

bool nsProxyInfo::IsHTTPS() {
  return mType == kProxyType_HTTPS || mType == kProxyType_MASQUE;
}

bool nsProxyInfo::IsSOCKS() {
  return mType == kProxyType_SOCKS || mType == kProxyType_SOCKS4;
}

bool nsProxyInfo::IsHttp3Proxy() { return mType == kProxyType_MASQUE; }

RefPtr<nsProxyInfo> nsProxyInfo::CloneChain() const {
  RefPtr<nsProxyInfo> first = new nsProxyInfo(*this);
  auto* tail = first.get();
  for (auto* next = mNext; next; next = next->mNext) {
    RefPtr<nsProxyInfo> copy = new nsProxyInfo(*next);
    copy.forget(&tail->mNext);
    tail = tail->mNext;
  }
  return first;
}

already_AddRefed<nsProxyInfo> nsProxyInfo::CloneProxyInfoWithNewResolveFlags(
    uint32_t aResolveFlags) {
  auto copy = CloneChain();
  for (auto* hop = copy.get(); hop; hop = hop->mNext) {
    hop->mResolveFlags = aResolveFlags;
    if (hop->mFlags & nsIProxyInfo::ALWAYS_TUNNEL_VIA_PROXY) {
      hop->mResolveFlags |= nsIProtocolProxyService::RESOLVE_ALWAYS_TUNNEL;
    }
  }
  return copy.forget();
}

already_AddRefed<nsProxyInfo> nsProxyInfo::CreateFallbackProxyInfo() {
  auto copy = CloneChain();
  for (auto* hop = copy.get(); hop; hop = hop->mNext) {
    if (hop->IsHttp3Proxy()) {
      hop->mType = kProxyType_HTTPS;
    }
  }
  return copy.forget();
}

}  // namespace net
}  // namespace mozilla
