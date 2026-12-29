/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "DNSServiceBase.h"

#include "DNS.h"
#include "ProxyUtils.h"
#include "mozilla/ClearOnShutdown.h"
#include "mozilla/Preferences.h"
#include "mozilla/StaticPrefs_network.h"
#include "nsIDNSService.h"
#include "nsIPrefBranch.h"
#include "nsThreadPool.h"
#include "nsThreadUtils.h"

#include "DNSLogging.h"

namespace mozilla::net {

static const char kPrefDisablePrefetch[] = "network.dns.disablePrefetch";

StaticRefPtr<nsIThreadPool> DNSServiceBase::sEtcHostsReaderPool;

NS_IMPL_ISUPPORTS(DNSServiceBase, nsIObserver)

void DNSServiceBase::AddPrefObserver(nsIPrefBranch* aPrefs) {
  // [pref-trie-audit] "network.dns.disablePrefetch" is an ambiguous prefix of
  // "network.dns.disablePrefetchFromHTTPS"; triggers only for the exact pref
  // ("disablePrefetchFromHTTPS" is a StaticPref and needs no callback).
  aPrefs->AddObserver(kPrefDisablePrefetch, this, false);
}

void DNSServiceBase::ReadPrefs(const char* aName) {
  if (!aName || !strcmp(aName, kPrefDisablePrefetch)) {
    mDisablePrefetch = Preferences::GetBool(kPrefDisablePrefetch, false) ||
                       (!StaticPrefs::network_dns_prefetch_via_proxy() &&
                        toolkit::system::HasProxyEnvVars());
  }
}

bool DNSServiceBase::DNSForbiddenByActiveProxy(const nsACString& aHostname,
                                               uint32_t aFlags) {
  // Socket transports have already resolved the route for their request.
  // Standalone DNS lookups have no channel or destination port.
  return !(aFlags & nsIDNSService::RESOLVE_IGNORE_SOCKS_DNS) &&
         !HostIsIPLiteral(aHostname) &&
         toolkit::system::ProxyResolvesHost(aHostname);
}

void DNSServiceBase::DoReadEtcHostsFile(ParsingCallback aCallback) {
  MOZ_ASSERT(XRE_IsParentProcess());

  auto readHostsTask = [aCallback]() {
    MOZ_ASSERT(!NS_IsMainThread(), "Must not run on the main thread");
    nsAutoCString path("/etc/hosts"_ns);

    LOG(("Reading hosts file at %s", path.get()));
    rust_parse_etc_hosts(&path, aCallback);
  };

  nsIThreadPool* pool = GetEtcHostsReaderPool();
  if (!pool) {
    return;
  }
  (void)pool->Dispatch(
      NS_NewRunnableFunction("Read /etc/hosts file", readHostsTask),
      NS_DISPATCH_NORMAL);
}

// Reading the hosts file can block forever, e.g. when security software
// holds it. A dedicated pool lets shutdown time out and leak the thread.
nsIThreadPool* DNSServiceBase::GetEtcHostsReaderPool() {
  MOZ_ASSERT(NS_IsMainThread());

  if (sEtcHostsReaderPool) {
    return sEtcHostsReaderPool;
  }
  if (PastShutdownPhase(ShutdownPhase::XPCOMShutdown)) {
    return nullptr;
  }

  nsCOMPtr<nsIThreadPool> pool = new nsThreadPool();
  MOZ_ALWAYS_SUCCEEDS(pool->SetThreadLimit(1));
  MOZ_ALWAYS_SUCCEEDS(pool->SetIdleThreadLimit(0));
  MOZ_ALWAYS_SUCCEEDS(pool->SetName("EtcHostsReader"_ns));
  sEtcHostsReaderPool = pool;

  RunOnShutdown(
      [] {
        nsCOMPtr<nsIThreadPool> pool = sEtcHostsReaderPool.forget();
        pool->ShutdownWithTimeout(
            StaticPrefs::network_dns_resolver_shutdown_timeout_ms());
      },
      ShutdownPhase::XPCOMShutdown);

  return sEtcHostsReaderPool;
}

}  // namespace mozilla::net
