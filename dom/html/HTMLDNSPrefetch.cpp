/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "HTMLDNSPrefetch.h"

#include "base/basictypes.h"
#include "mozilla/Components.h"
#include "mozilla/OriginAttributes.h"
#include "mozilla/StaticPrefs_network.h"
#include "mozilla/StoragePrincipalHelper.h"
#include "mozilla/dom/Document.h"
#include "mozilla/dom/Element.h"
#include "mozilla/dom/HTMLAnchorElement.h"
#include "mozilla/dom/HTMLLinkElement.h"
#include "mozilla/net/NeckoChild.h"
#include "mozilla/net/NeckoCommon.h"
#include "nsCOMPtr.h"
#include "nsICancelable.h"
#include "nsIChannel.h"
#include "nsIDNSListener.h"
#include "nsIDNSRecord.h"
#include "nsIDNSService.h"
#include "nsIObserverService.h"
#include "nsIProtocolProxyCallback.h"
#include "nsIProtocolProxyService.h"
#include "nsIProxyInfo.h"
#include "nsITimer.h"
#include "nsIURI.h"
#include "nsIWebProgress.h"
#include "nsIWebProgressListener.h"
#include "nsNetCID.h"
#include "nsNetUtil.h"
#include "nsPIDNSService.h"
#include "nsString.h"
#include "nsThreadUtils.h"

using namespace mozilla::net;

namespace mozilla::dom {

class NoOpDNSListener final : public nsIDNSListener {
  // This class exists to give a safe callback no-op DNSListener
 public:
  NS_DECL_THREADSAFE_ISUPPORTS
  NS_DECL_NSIDNSLISTENER

  NoOpDNSListener() = default;

 private:
  ~NoOpDNSListener() = default;
};

NS_IMPL_ISUPPORTS(NoOpDNSListener, nsIDNSListener)

NS_IMETHODIMP
NoOpDNSListener::OnLookupComplete(nsICancelable* request, nsIDNSRecord* rec,
                                  nsresult status) {
  return NS_OK;
}

// This is just a (size) optimization and could be avoided by storing the
// SupportsDNSPrefetch pointer of the element in the prefetch queue, but given
// we need this for GetURIForDNSPrefetch...
static SupportsDNSPrefetch& ToSupportsDNSPrefetch(Element& aElement) {
  if (auto* link = HTMLLinkElement::FromNode(aElement)) {
    return *link;
  }
  auto* anchor = HTMLAnchorElement::FromNode(aElement);
  MOZ_DIAGNOSTIC_ASSERT(anchor);
  return *anchor;
}

nsIURI* SupportsDNSPrefetch::GetURIForDNSPrefetch(Element& aElement) {
  MOZ_ASSERT(&ToSupportsDNSPrefetch(aElement) == this);
  if (auto* link = HTMLLinkElement::FromNode(aElement)) {
    return link->GetURI();
  }
  auto* anchor = HTMLAnchorElement::FromNode(aElement);
  MOZ_DIAGNOSTIC_ASSERT(anchor);
  return anchor->GetURI();
}

class DeferredDNSPrefetches final : public nsIWebProgressListener,
                                    public nsSupportsWeakReference,
                                    public nsIObserver,
                                    public nsIProtocolProxyCallback {
 public:
  NS_DECL_ISUPPORTS
  NS_DECL_NSIWEBPROGRESSLISTENER
  NS_DECL_NSIOBSERVER
  NS_DECL_NSIPROTOCOLPROXYCALLBACK

  DeferredDNSPrefetches();

  void Activate();
  nsresult Add(nsIDNSService::DNSFlags flags, SupportsDNSPrefetch&, Element&);

  void RemoveUnboundLinks();
  nsresult Resolve(const HTMLDNSPrefetchArgs& aArgs, nsIURI* aURI);
  bool CancelPending(const HTMLDNSPrefetchArgs& aArgs, nsresult aReason);
  void Shutdown();

 private:
  ~DeferredDNSPrefetches();
  void Flush();

  void SubmitQueue();
  void SubmitQueueEntry(Element& aElement, nsIDNSService::DNSFlags aFlags);

  struct Pending {
    nsCOMPtr<nsICancelable> mRequest;
    HTMLDNSPrefetchArgs mArgs;
  };
  nsTArray<Pending> mPending;

  uint16_t mHead;
  uint16_t mTail;
  uint32_t mActiveLoaderCount;

  nsCOMPtr<nsITimer> mTimer;
  bool mTimerArmed;
  static void Tick(nsITimer* aTimer, void* aClosure);

  static const int sMaxDeferred = 512;  // keep power of 2 for masking
  static const int sMaxDeferredMask = (sMaxDeferred - 1);

  struct deferred_entry {
    nsIDNSService::DNSFlags mFlags;
    // SupportsDNSPrefetch clears this raw pointer in Destroyed().
    Element* mElement;
  } mEntries[sMaxDeferred];
};

static NS_DEFINE_CID(kDNSServiceCID, NS_DNSSERVICE_CID);
static bool sInitialized = false;
static nsPIDNSService* sDNSService = nullptr;
static DeferredDNSPrefetches* sPrefetches = nullptr;
static NoOpDNSListener* sDNSListener = nullptr;

nsresult HTMLDNSPrefetch::Initialize() {
  if (sInitialized) {
    NS_WARNING("Initialize() called twice");
    return NS_OK;
  }

  sPrefetches = new DeferredDNSPrefetches();
  NS_ADDREF(sPrefetches);

  sDNSListener = new NoOpDNSListener();
  NS_ADDREF(sDNSListener);

  sPrefetches->Activate();

  if (IsNeckoChild()) NeckoChild::InitNeckoChild();

  sInitialized = true;
  return NS_OK;
}

nsresult HTMLDNSPrefetch::Shutdown() {
  if (!sInitialized) {
    NS_WARNING("Not Initialized");
    return NS_OK;
  }
  sInitialized = false;
  sPrefetches->Shutdown();
  NS_IF_RELEASE(sDNSService);
  NS_IF_RELEASE(sPrefetches);
  NS_IF_RELEASE(sDNSListener);

  return NS_OK;
}

static bool EnsureDNSService() {
  if (sDNSService) {
    return true;
  }

  NS_IF_RELEASE(sDNSService);
  nsresult rv;
  rv = CallGetService(kDNSServiceCID, &sDNSService);
  if (NS_FAILED(rv)) {
    return false;
  }

  return !!sDNSService;
}

bool HTMLDNSPrefetch::IsAllowed(Document* aDocument) {
  // Do not use prefetch if the document's node principal is the system
  // principal.
  nsCOMPtr<nsIPrincipal> principal = aDocument->NodePrincipal();
  if (principal->IsSystemPrincipal()) {
    return false;
  }

  // There is no need to do prefetch on non UI scenarios such as XMLHttpRequest.
  return aDocument->IsDNSPrefetchAllowed() && aDocument->GetWindow();
}

nsIDNSService::DNSFlags HTMLDNSPrefetch::PriorityToDNSServiceFlags(
    Priority aPriority) {
  switch (aPriority) {
    case Priority::Low:
      return nsIDNSService::RESOLVE_PRIORITY_LOW;
    case Priority::Medium:
      return nsIDNSService::RESOLVE_PRIORITY_MEDIUM;
    case Priority::High:
      return nsIDNSService::RESOLVE_DEFAULT_FLAGS;
  }
  MOZ_ASSERT_UNREACHABLE("Unknown priority");
  return nsIDNSService::RESOLVE_DEFAULT_FLAGS;
}

nsresult HTMLDNSPrefetch::DeferPrefetch(SupportsDNSPrefetch& aSupports,
                                        Element& aElement, Priority aPriority) {
  MOZ_ASSERT(&ToSupportsDNSPrefetch(aElement) == &aSupports);
  if (!(sInitialized && sPrefetches && sDNSListener) || !EnsureDNSService()) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  return sPrefetches->Add(
      PriorityToDNSServiceFlags(aPriority),
      aSupports, aElement);
}

// Issues the speculative address prefetch for `aHost`. When Happy Eyeballs is
// enabled, issues two per-family lookups (A and AAAA) instead of one AF_UNSPEC
// lookup so a later HE connection can reuse them; the AAAA lookup is skipped
// when IPv6 is disabled. Returns the result of the first issued lookup.
static nsresult IssueSpeculativeAddrPrefetch(
    const nsACString& aHost, nsIDNSService::DNSFlags aFlags,
    const OriginAttributes& aOriginAttributes) {
  auto resolve = [&](nsIDNSService::DNSFlags aResolveFlags) -> nsresult {
    nsCOMPtr<nsICancelable> tmpOutstanding;
    return sDNSService->AsyncResolveNative(
        aHost, nsIDNSService::RESOLVE_TYPE_DEFAULT,
        aResolveFlags | nsIDNSService::RESOLVE_SPECULATE, -1, sDNSListener,
        nullptr, aOriginAttributes, getter_AddRefs(tmpOutstanding));
  };

  if (!StaticPrefs::network_http_happy_eyeballs_enabled()) {
    return resolve(aFlags);
  }

  nsresult rv = resolve(aFlags | nsIDNSService::RESOLVE_DISABLE_IPV6);
  if (NS_FAILED(rv)) {
    return rv;
  }
  if (!StaticPrefs::network_dns_disableIPv6()) {
    rv = resolve(aFlags | nsIDNSService::RESOLVE_DISABLE_IPV4);
  }
  return rv;
}

// Cancels a prefetch issued by IssueSpeculativeAddrPrefetch, cancelling both
// per-family lookups when Happy Eyeballs is enabled to match what was issued.
static nsresult CancelSpeculativeAddrPrefetch(
    const nsACString& aHost, nsIDNSService::DNSFlags aFlags, nsresult aReason,
    const OriginAttributes& aOriginAttributes) {
  auto cancel = [&](nsIDNSService::DNSFlags aResolveFlags) -> nsresult {
    return sDNSService->CancelAsyncResolveNative(
        aHost, nsIDNSService::RESOLVE_TYPE_DEFAULT,
        aResolveFlags | nsIDNSService::RESOLVE_SPECULATE, -1, sDNSListener,
        aReason, aOriginAttributes);
  };

  if (!StaticPrefs::network_http_happy_eyeballs_enabled()) {
    return cancel(aFlags);
  }

  nsresult rv = cancel(aFlags | nsIDNSService::RESOLVE_DISABLE_IPV6);
  if (!StaticPrefs::network_dns_disableIPv6()) {
    (void)cancel(aFlags | nsIDNSService::RESOLVE_DISABLE_IPV4);
  }
  return rv;
}

// Only the destination origin is needed to select a proxy. Never send user
// information, the path, or query parameters with a speculative lookup.
static nsCString PrefetchOrigin(nsIURI& aURI) {
  nsAutoCString authority;
  if ((!aURI.SchemeIs("http") && !aURI.SchemeIs("https")) ||
      NS_FAILED(aURI.GetAsciiHostPort(authority)) || authority.IsEmpty()) {
    return {};
  }
  nsCString origin(aURI.SchemeIs("https") ? "https://"_ns : "http://"_ns);
  origin.Append(authority);
  origin.Append('/');
  return origin;
}

nsresult DeferredDNSPrefetches::Resolve(const HTMLDNSPrefetchArgs& aArgs,
                                        nsIURI* aURI) {
  bool enabled = false;
  if (NS_FAILED(sDNSService->GetPrefetchEnabled(&enabled)) || !enabled) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  if (mPending.Length() >= sMaxDeferred) {
    return NS_ERROR_DNS_LOOKUP_QUEUE_FULL;
  }
  nsCOMPtr<nsIProtocolProxyService> service =
      components::ProtocolProxy::Service();
  if (!service) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  nsCOMPtr<nsICancelable> request;
  nsresult rv = service->AsyncResolve(aURI, 0, this, getter_AddRefs(request));
  if (NS_SUCCEEDED(rv) && request && sInitialized) {
    mPending.AppendElement(Pending{request, aArgs});
  }
  return rv;
}

bool DeferredDNSPrefetches::CancelPending(const HTMLDNSPrefetchArgs& aArgs,
                                          nsresult aReason) {
  for (size_t i = 0; i < mPending.Length(); ++i) {
    const auto& args = mPending[i].mArgs;
    if (args.origin() == aArgs.origin() && args.flags() == aArgs.flags() &&
        args.originAttributes() == aArgs.originAttributes()) {
      auto request = std::move(mPending[i].mRequest);
      mPending.UnorderedRemoveElementAt(i);
      request->Cancel(aReason);
      return true;
    }
  }
  return false;
}

void DeferredDNSPrefetches::Shutdown() {
  while (!mPending.IsEmpty()) {
    mPending.PopLastElement().mRequest->Cancel(NS_ERROR_ABORT);
  }
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnProxyAvailable(nsICancelable* aRequest,
                                        nsIChannel* aChannel,
                                        nsIProxyInfo* aProxy,
                                        nsresult aStatus) {
  size_t index = 0;
  while (index < mPending.Length() && mPending[index].mRequest != aRequest) {
    ++index;
  }
  if (index == mPending.Length()) {
    return NS_OK;  // Canceled while waiting for the proxy.
  }
  auto args = std::move(mPending[index].mArgs);
  mPending.UnorderedRemoveElementAt(index);
  nsAutoCString type;
  if (NS_FAILED(aStatus) || !sInitialized ||
      (aProxy &&
       (NS_FAILED(aProxy->GetType(type)) || !type.EqualsLiteral("direct")))) {
    return NS_OK;
  }

  nsCOMPtr<nsIURI> uri;
  nsAutoCString host;
  if (!aChannel || NS_FAILED(aChannel->GetURI(getter_AddRefs(uri))) || !uri ||
      PrefetchOrigin(*uri) != args.origin() ||
      NS_FAILED(uri->GetAsciiHost(host)) || host.IsEmpty()) {
    return NS_OK;
  }
  const auto& oa = args.originAttributes();
  auto flags = args.flags();
  if (StaticPrefs::network_dns_upgrade_with_https_rr() ||
      StaticPrefs::network_dns_use_https_rr_as_altsvc()) {
    nsCOMPtr<nsICancelable> request;
    (void)sDNSService->AsyncResolveNative(
        host, nsIDNSService::RESOLVE_TYPE_HTTPSSVC,
        flags | nsIDNSService::RESOLVE_SPECULATE, -1, sDNSListener, nullptr, oa,
        getter_AddRefs(request));
  }
  return IssueSpeculativeAddrPrefetch(host, flags, oa);
}

nsresult HTMLDNSPrefetch::Prefetch(const HTMLDNSPrefetchArgs& aRequest) {
  if (aRequest.origin().IsEmpty()) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  if (IsNeckoChild()) {
    return gNeckoChild && gNeckoChild->SendHTMLDNSPrefetch(aRequest)
               ? NS_OK
               : NS_ERROR_NOT_AVAILABLE;
  }
  nsCOMPtr<nsIURI> uri;
  if (!sInitialized || !EnsureDNSService() ||
      NS_FAILED(NS_NewURI(getter_AddRefs(uri), aRequest.origin())) ||
      PrefetchOrigin(*uri) != aRequest.origin()) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  return sPrefetches->Resolve(aRequest, uri);
}

nsresult HTMLDNSPrefetch::Prefetch(nsIURI& aURI,
                                   const OriginAttributes& aAttributes,
                                   Priority aPriority) {
  return Prefetch(HTMLDNSPrefetchArgs(PrefetchOrigin(aURI), aAttributes,
                                      PriorityToDNSServiceFlags(aPriority)));
}

static bool BuildPrefetchArgs(SupportsDNSPrefetch& aSupports, Element& aElement,
                              nsIDNSService::DNSFlags aFlags,
                              HTMLDNSPrefetchArgs& aOut) {
  nsIURI* uri = aSupports.GetURIForDNSPrefetch(aElement);
  if (!uri) {
    return false;
  }
  auto origin = PrefetchOrigin(*uri);
  if (origin.IsEmpty()) {
    return false;
  }
  OriginAttributes oa;
  StoragePrincipalHelper::GetOriginAttributesForNetworkState(
      aElement.OwnerDoc(), oa);
  aOut = HTMLDNSPrefetchArgs(origin, oa, aFlags);
  return true;
}

nsresult HTMLDNSPrefetch::CancelPrefetch(SupportsDNSPrefetch& aSupports,
                                         Element& aElement, Priority aPriority,
                                         nsresult aReason) {
  HTMLDNSPrefetchArgs args;
  if (!BuildPrefetchArgs(aSupports, aElement,
                         PriorityToDNSServiceFlags(aPriority), args)) {
    return NS_OK;
  }
  return CancelPrefetch(args, aReason);
}

nsresult HTMLDNSPrefetch::CancelPrefetch(const HTMLDNSPrefetchArgs& aRequest,
                                         nsresult aReason) {
  if (IsNeckoChild()) {
    if (gNeckoChild && gNeckoChild->CanSend()) {
      gNeckoChild->SendCancelHTMLDNSPrefetch(aRequest, aReason);
    }
    return NS_OK;
  }
  nsCOMPtr<nsIURI> uri;
  nsAutoCString host;
  if (!sInitialized || !EnsureDNSService() ||
      NS_FAILED(NS_NewURI(getter_AddRefs(uri), aRequest.origin())) ||
      PrefetchOrigin(*uri) != aRequest.origin() ||
      NS_FAILED(uri->GetAsciiHost(host)) || host.IsEmpty()) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  if (sPrefetches->CancelPending(aRequest, aReason)) {
    return NS_OK;
  }
  auto flags = aRequest.flags();
  const auto& oa = aRequest.originAttributes();
  nsresult rv = CancelSpeculativeAddrPrefetch(host, flags, aReason, oa);
  if (StaticPrefs::network_dns_upgrade_with_https_rr() ||
      StaticPrefs::network_dns_use_https_rr_as_altsvc()) {
    (void)sDNSService->CancelAsyncResolveNative(
        host, nsIDNSService::RESOLVE_TYPE_HTTPSSVC,
        flags | nsIDNSService::RESOLVE_SPECULATE, -1, sDNSListener, aReason,
        oa);
  }
  return rv;
}

void HTMLDNSPrefetch::ElementDestroyed(Element& aElement,
                                       SupportsDNSPrefetch& aSupports) {
  MOZ_ASSERT(&ToSupportsDNSPrefetch(aElement) == &aSupports);
  MOZ_ASSERT(aSupports.IsInDNSPrefetch());
  if (sPrefetches) {
    // Clean up all the possible links at once.
    sPrefetches->RemoveUnboundLinks();
  }
}

void HTMLDNSPrefetch::SendRequest(Element& aElement,
                                  nsIDNSService::DNSFlags aFlags) {
  auto& supports = ToSupportsDNSPrefetch(aElement);
  HTMLDNSPrefetchArgs args;
  if (BuildPrefetchArgs(supports, aElement, aFlags, args) &&
      NS_SUCCEEDED(Prefetch(args))) {
    supports.DNSPrefetchRequestStarted();
  }
}

void SupportsDNSPrefetch::TryDNSPrefetch(
    Element& aOwner, HTMLDNSPrefetch::PrefetchSource aSource) {
  MOZ_ASSERT(aOwner.IsInComposedDoc());
  if (HTMLDNSPrefetch::IsAllowed(aOwner.OwnerDoc())) {
    if (!(sInitialized && sDNSListener) || !EnsureDNSService()) {
      return;
    }

    if (aSource == HTMLDNSPrefetch::PrefetchSource::AnchorSpeculativePrefetch) {
      HTMLDNSPrefetch::DeferPrefetch(*this, aOwner,
                                     HTMLDNSPrefetch::Priority::Low);
    } else if (aSource == HTMLDNSPrefetch::PrefetchSource::LinkDnsPrefetch) {
      HTMLDNSPrefetch::SendRequest(
          aOwner, HTMLDNSPrefetch::PriorityToDNSServiceFlags(
                      HTMLDNSPrefetch::Priority::High));
    } else {
      MOZ_ASSERT_UNREACHABLE("Unknown DNS prefetch type");
    }
  }
}

void SupportsDNSPrefetch::CancelDNSPrefetch(Element& aOwner) {
  // If prefetch was deferred, clear flag and move on
  if (mDNSPrefetchDeferred) {
    mDNSPrefetchDeferred = false;
    // Else if prefetch was requested, clear flag and send cancellation
  } else if (mDNSPrefetchRequested) {
    mDNSPrefetchRequested = false;
    // Possible that hostname could have changed since binding, but since this
    // covers common cases, most DNS prefetch requests will be canceled
    HTMLDNSPrefetch::CancelPrefetch(*this, aOwner,
                                    HTMLLinkElement::FromNode(aOwner)
                                        ? HTMLDNSPrefetch::Priority::High
                                        : HTMLDNSPrefetch::Priority::Low,
                                    NS_ERROR_ABORT);
  }
}

DeferredDNSPrefetches::DeferredDNSPrefetches()
    : mHead(0), mTail(0), mActiveLoaderCount(0), mTimerArmed(false) {
  mTimer = NS_NewTimer();
}

DeferredDNSPrefetches::~DeferredDNSPrefetches() {
  if (mTimerArmed) {
    mTimerArmed = false;
    mTimer->Cancel();
  }

  Flush();
}

NS_IMPL_ISUPPORTS(DeferredDNSPrefetches, nsIWebProgressListener,
                  nsISupportsWeakReference, nsIObserver,
                  nsIProtocolProxyCallback)

void DeferredDNSPrefetches::Flush() {
  for (; mHead != mTail; mTail = (mTail + 1) & sMaxDeferredMask) {
    Element* element = mEntries[mTail].mElement;
    if (element) {
      ToSupportsDNSPrefetch(*element).ClearIsInDNSPrefetch();
    }
    mEntries[mTail].mElement = nullptr;
  }
}

nsresult DeferredDNSPrefetches::Add(nsIDNSService::DNSFlags flags,
                                    SupportsDNSPrefetch& aSupports,
                                    Element& aElement) {
  // The FIFO has no lock, so it can only be accessed on main thread
  NS_ASSERTION(NS_IsMainThread(),
               "DeferredDNSPrefetches::Add must be on main thread");

  aSupports.DNSPrefetchRequestDeferred();

  if (((mHead + 1) & sMaxDeferredMask) == mTail) {
    return NS_ERROR_DNS_LOOKUP_QUEUE_FULL;
  }

  aSupports.SetIsInDNSPrefetch();
  mEntries[mHead].mFlags = flags;
  mEntries[mHead].mElement = &aElement;
  mHead = (mHead + 1) & sMaxDeferredMask;

  if (!mActiveLoaderCount && !mTimerArmed && mTimer) {
    mTimerArmed = true;
    mTimer->InitWithNamedFuncCallback(
        Tick, this, 2000, nsITimer::TYPE_ONE_SHOT,
        "HTMLDNSPrefetch::DeferredDNSPrefetches::Tick"_ns);
  }

  return NS_OK;
}

void DeferredDNSPrefetches::SubmitQueue() {
  NS_ASSERTION(NS_IsMainThread(),
               "DeferredDNSPrefetches::SubmitQueue must be on main thread");
  if (!EnsureDNSService()) {
    return;
  }

  if (IsNeckoChild()) {
    nsTArray<HTMLDNSPrefetchArgs> batch;
    for (; mHead != mTail; mTail = (mTail + 1) & sMaxDeferredMask) {
      Element* element = mEntries[mTail].mElement;
      nsIDNSService::DNSFlags flags = mEntries[mTail].mFlags;
      mEntries[mTail].mElement = nullptr;
      if (!element) {
        continue;
      }
      auto& supports = ToSupportsDNSPrefetch(*element);
      supports.ClearIsInDNSPrefetch();
      if (!supports.IsDNSPrefetchRequestDeferred()) {
        continue;
      }
      HTMLDNSPrefetchArgs args;
      if (BuildPrefetchArgs(supports, *element, flags, args)) {
        supports.DNSPrefetchRequestStarted();
        batch.AppendElement(std::move(args));
      }
    }
    if (!batch.IsEmpty() && gNeckoChild) {
      gNeckoChild->SendHTMLDNSPrefetchBatch(std::move(batch));
    }
  } else {
    for (; mHead != mTail; mTail = (mTail + 1) & sMaxDeferredMask) {
      Element* element = mEntries[mTail].mElement;
      if (!element) {
        continue;
      }
      SubmitQueueEntry(*element, mEntries[mTail].mFlags);
      mEntries[mTail].mElement = nullptr;
    }
  }

  if (mTimerArmed) {
    mTimerArmed = false;
    mTimer->Cancel();
  }
}

void DeferredDNSPrefetches::SubmitQueueEntry(Element& aElement,
                                             nsIDNSService::DNSFlags aFlags) {
  auto& supports = ToSupportsDNSPrefetch(aElement);
  supports.ClearIsInDNSPrefetch();

  // Only prefetch here if request was deferred and deferral not cancelled
  if (!supports.IsDNSPrefetchRequestDeferred()) {
    return;
  }

  HTMLDNSPrefetch::SendRequest(aElement, aFlags);
}

void DeferredDNSPrefetches::Activate() {
  // Register as an observer for the document loader
  nsCOMPtr<nsIWebProgress> progress = components::DocLoader::Service();
  if (progress)
    progress->AddProgressListener(this, nsIWebProgress::NOTIFY_STATE_DOCUMENT);

  // Register as an observer for xpcom shutdown events so we can drop any
  // element refs
  nsCOMPtr<nsIObserverService> observerService =
      mozilla::services::GetObserverService();
  if (observerService)
    observerService->AddObserver(this, "xpcom-shutdown", true);
}

void DeferredDNSPrefetches::RemoveUnboundLinks() {
  uint16_t tail = mTail;
  while (mHead != tail) {
    Element* element = mEntries[tail].mElement;
    if (element && !element->IsInComposedDoc()) {
      ToSupportsDNSPrefetch(*element).ClearIsInDNSPrefetch();
      mEntries[tail].mElement = nullptr;
    }
    tail = (tail + 1) & sMaxDeferredMask;
  }
}

// nsITimer related method

void DeferredDNSPrefetches::Tick(nsITimer* aTimer, void* aClosure) {
  auto* self = static_cast<DeferredDNSPrefetches*>(aClosure);

  NS_ASSERTION(NS_IsMainThread(),
               "DeferredDNSPrefetches::Tick must be on main thread");
  NS_ASSERTION(self->mTimerArmed, "Timer is not armed");

  self->mTimerArmed = false;

  // If the queue is not submitted here because there are outstanding pages
  // being loaded, there is no need to rearm the timer as the queue will be
  // submtited when those loads complete.
  if (!self->mActiveLoaderCount) {
    self->SubmitQueue();
  }
}

//////////// nsIWebProgressListener methods

NS_IMETHODIMP
DeferredDNSPrefetches::OnStateChange(nsIWebProgress* aWebProgress,
                                     nsIRequest* aRequest,
                                     uint32_t progressStateFlags,
                                     nsresult aStatus) {
  // The FIFO has no lock, so it can only be accessed on main thread
  NS_ASSERTION(NS_IsMainThread(),
               "DeferredDNSPrefetches::OnStateChange must be on main thread");

  if (progressStateFlags & STATE_IS_DOCUMENT) {
    if (progressStateFlags & STATE_STOP) {
      // Initialization may have missed a STATE_START notification, so do
      // not go negative
      if (mActiveLoaderCount) mActiveLoaderCount--;

      if (!mActiveLoaderCount) {
        SubmitQueue();
      }
    } else if (progressStateFlags & STATE_START)
      mActiveLoaderCount++;
  }

  return NS_OK;
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnProgressChange(nsIWebProgress* aProgress,
                                        nsIRequest* aRequest,
                                        int32_t curSelfProgress,
                                        int32_t maxSelfProgress,
                                        int32_t curTotalProgress,
                                        int32_t maxTotalProgress) {
  return NS_OK;
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnLocationChange(nsIWebProgress* aWebProgress,
                                        nsIRequest* aRequest, nsIURI* location,
                                        uint32_t aFlags) {
  return NS_OK;
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnStatusChange(nsIWebProgress* aWebProgress,
                                      nsIRequest* aRequest, nsresult aStatus,
                                      const char16_t* aMessage) {
  return NS_OK;
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnSecurityChange(nsIWebProgress* aWebProgress,
                                        nsIRequest* aRequest, uint32_t aState) {
  return NS_OK;
}

NS_IMETHODIMP
DeferredDNSPrefetches::OnContentBlockingEvent(nsIWebProgress* aWebProgress,
                                              nsIRequest* aRequest,
                                              uint32_t aEvent) {
  return NS_OK;
}

//////////// nsIObserver method

NS_IMETHODIMP
DeferredDNSPrefetches::Observe(nsISupports* subject, const char* topic,
                               const char16_t* data) {
  if (!strcmp(topic, "xpcom-shutdown")) Flush();

  return NS_OK;
}

}  // namespace mozilla::dom
