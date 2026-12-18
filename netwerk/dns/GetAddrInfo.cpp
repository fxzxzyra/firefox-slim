/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "GetAddrInfo.h"

#include <utility>

#include "mozilla/ClearOnShutdown.h"
#include "mozilla/Logging.h"
#include "mozilla/StaticMutex.h"
#include "mozilla/StaticPrefs_network.h"
#include "mozilla/net/DNS.h"
#include "mozilla/net/DNSPacket.h"
#include "nsError.h"
#include "nsHostResolver.h"
#include "nsIDNSService.h"
#include "nsINetworkLinkService.h"
#include "prerror.h"
#include "prinrval.h"
#include "prnetdb.h"
#include "prthread.h"

namespace mozilla::net {

static StaticMutex gOverrideServiceMutex;
static StaticRefPtr<NativeDNSResolverOverride> gOverrideService;
static Atomic<bool, Relaxed> gOverrideServiceUsed{false};

LazyLogModule gGetAddrInfoLog("GetAddrInfo");
#define LOG(msg, ...) \
  MOZ_LOG(gGetAddrInfoLog, LogLevel::Debug, ("[DNS]: " msg, ##__VA_ARGS__))

static already_AddRefed<NativeDNSResolverOverride> GetOverrideSingleton() {
  StaticMutexAutoLock lock(gOverrideServiceMutex);
  if (!gOverrideService) {
    gOverrideService = new NativeDNSResolverOverride();
    gOverrideServiceUsed = true;
    RunOnShutdown([] {
      gOverrideServiceUsed = false;
      StaticMutexAutoLock lock(gOverrideServiceMutex);
      gOverrideService = nullptr;
    });
  }
  return do_AddRef(gOverrideService);
}

////////////////////////////////////
// PORTABLE RUNTIME IMPLEMENTATION//
////////////////////////////////////

static bool SkipIPv6DNSLookup() {
  return StaticPrefs::network_dns_skip_ipv6_when_no_addresses() &&
         !nsINetworkLinkService::HasNonLocalIPv6Address();
}

static MOZ_ALWAYS_INLINE nsresult
_GetAddrInfo_Portable(const nsACString& aCanonHost, uint16_t aAddressFamily,
                      nsIDNSService::DNSFlags aFlags, AddrInfo** aAddrInfo) {
  MOZ_ASSERT(!aCanonHost.IsEmpty());
  MOZ_ASSERT(aAddrInfo);

  // We accept the same aFlags that nsHostResolver::ResolveHost accepts, but we
  // need to translate the aFlags into a form that PR_GetAddrInfoByName
  // accepts.
  int prFlags = PR_AI_ADDRCONFIG;
  if (!(aFlags & nsIDNSService::RESOLVE_CANONICAL_NAME)) {
    prFlags |= PR_AI_NOCANONNAME;
  }

  // We need to remove IPv4 records manually because PR_GetAddrInfoByName
  // doesn't support PR_AF_INET6.
  bool disableIPv4 = aAddressFamily == PR_AF_INET6;
  if (disableIPv4) {
    aAddressFamily = PR_AF_UNSPEC;
  }

  if (SkipIPv6DNSLookup()) {
    // If the family was AF_UNSPEC initially, make it AF_INET
    // when there are no IPv6 addresses.
    // If the DNS request specified IPv6 specifically, let it
    // go through.
    if (aAddressFamily == PR_AF_UNSPEC && !disableIPv4) {
      aAddressFamily = PR_AF_INET;
    }
  }

  LOG("Resolving %s using PR_GetAddrInfoByName",
      PromiseFlatCString(aCanonHost).get());
  PRAddrInfo* prai = PR_GetAddrInfoByName(PromiseFlatCString(aCanonHost).get(),
                                          aAddressFamily, prFlags);

  if (!prai) {
    LOG("PR_GetAddrInfoByName returned null PR_GetError:%d PR_GetOSErrpr:%d",
        PR_GetError(), PR_GetOSError());
    return NS_ERROR_UNKNOWN_HOST;
  }

  nsAutoCString canonName;
  if (aFlags & nsIDNSService::RESOLVE_CANONICAL_NAME) {
    canonName.Assign(PR_GetCanonNameFromAddrInfo(prai));
  }

  bool filterNameCollision =
      !(aFlags & nsIDNSService::RESOLVE_ALLOW_NAME_COLLISION);
  RefPtr<AddrInfo> ai(new AddrInfo(aCanonHost, prai, disableIPv4,
                                   filterNameCollision, canonName));
  PR_FreeAddrInfo(prai);
  if (ai->Addresses().IsEmpty()) {
    LOG("PR_GetAddrInfoByName returned empty address list");
    return NS_ERROR_UNKNOWN_HOST;
  }

  ai.forget(aAddrInfo);

  LOG("PR_GetAddrInfoByName resolved successfully");
  return NS_OK;
}

//////////////////////////////////////
// COMMON/PLATFORM INDEPENDENT CODE //
//////////////////////////////////////
bool FindAddrOverride(const nsACString& aHost, uint16_t aAddressFamily,
                      nsIDNSService::DNSFlags aFlags, AddrInfo** aAddrInfo) {
  if (!gOverrideServiceUsed) {
    return false;
  }

  RefPtr<NativeDNSResolverOverride> overrideService = GetOverrideSingleton();
  if (!overrideService) {
    return false;
  }
  {
    AutoReadLock lock(overrideService->mLock);
    auto overrides = overrideService->mOverrides.Lookup(aHost);
    if (!overrides) {
      return false;
    }
    nsCString* cname = nullptr;
    if (aFlags & nsIDNSService::RESOLVE_CANONICAL_NAME) {
      cname = overrideService->mCnames.Lookup(aHost).DataPtrOrNull();
    }

    RefPtr<AddrInfo> ai;

    nsTArray<NetAddr> addresses;
    for (const auto& ip : *overrides) {
      if (aAddressFamily != AF_UNSPEC && ip.raw.family != aAddressFamily) {
        continue;
      }
      addresses.AppendElement(ip);
    }

    if (!cname) {
      ai = new AddrInfo(aHost, std::move(addresses));
    } else {
      ai = new AddrInfo(aHost, *cname, std::move(addresses));
    }

    ai.forget(aAddrInfo);
  }
  const auto type = aAddressFamily == AF_INET
                        ? nsINativeDNSResolverOverride::TYPE_IPV4
                    : aAddressFamily == AF_INET6
                        ? nsINativeDNSResolverOverride::TYPE_IPV6
                        : nsINativeDNSResolverOverride::TYPE_UNSPEC;
  overrideService->DelayLookup(aHost, type);
  return true;
}

nsresult GetAddrInfo(const nsACString& aHost, uint16_t aAddressFamily,
                     nsIDNSService::DNSFlags aFlags, AddrInfo** aAddrInfo) {
  if (NS_WARN_IF(aHost.IsEmpty()) || NS_WARN_IF(!aAddrInfo)) {
    return NS_ERROR_NULL_POINTER;
  }
  *aAddrInfo = nullptr;

  if (StaticPrefs::network_dns_disabled()) {
    return NS_ERROR_UNKNOWN_HOST;
  }

  // If there is an override for this host, then we synthetize a result.
  if (gOverrideServiceUsed &&
      FindAddrOverride(aHost, aAddressFamily, aFlags, aAddrInfo)) {
    LOG("Returning IP address from NativeDNSResolverOverride");
    return (*aAddrInfo)->Addresses().Length() ? NS_OK : NS_ERROR_UNKNOWN_HOST;
  }

  nsAutoCString host;
  if (StaticPrefs::network_dns_copy_string_before_call()) {
    host = Substring(aHost.BeginReading(), aHost.Length());
    MOZ_ASSERT(aHost.BeginReading() != host.BeginReading());
  } else {
    host = aHost;
  }

  if (StaticPrefs::network_dns_native_is_localhost()) {
    // pretend we use the given host but use IPv4 localhost instead!
    host = "localhost"_ns;
    aAddressFamily = PR_AF_INET;
  }

  RefPtr<AddrInfo> info;
  nsresult rv =
      _GetAddrInfo_Portable(host, aAddressFamily, aFlags, getter_AddRefs(info));

  info.forget(aAddrInfo);
  return rv;
}

bool FindHTTPSRecordOverride(const nsACString& aHost,
                             const Maybe<nsCString>& aOriginHost,
                             TypeRecordResultType& aResult, uint32_t& aTTL,
                             HTTPSAliasTarget& aAlias) {
  LOG("FindHTTPSRecordOverride aHost=%s", PromiseFlatCString(aHost).get());
  if (!gOverrideServiceUsed) {
    return false;
  }
  RefPtr<NativeDNSResolverOverride> overrideService = GetOverrideSingleton();
  if (!overrideService) {
    return false;
  }

  DNSPacket packet;
  packet.SetOriginHost(aOriginHost);
  nsAutoCString host(aHost);
  nsresult rv;
  {
    AutoReadLock lock(overrideService->mLock);
    auto overrides = overrideService->mHTTPSRecordOverrides.Lookup(aHost);
    if (!overrides) {
      // No override entry for this host. Return false so the caller falls back to
      // a real platform lookup, mirroring FindAddrOverride / the A/AAAA path.
      return false;
    }

    // From here on the host has an override entry, so it is authoritative: we
    // always return true and never fall through to a real lookup, even if the
    // override yields no usable record (aResult/aAlias carry the outcome).
    LOG("resolving %s\n", host.get());
    // Perform the query
    rv = packet.FillBuffer(
        [&](unsigned char response[DNSPacket::MAX_SIZE]) -> int {
          if (overrides->Length() > DNSPacket::MAX_SIZE) {
            return -1;
          }
          memcpy(response, overrides->Elements(), overrides->Length());
          return overrides->Length();
        });
  }
  overrideService->DelayLookup(aHost,
                              nsINativeDNSResolverOverride::TYPE_HTTPS);
  if (NS_FAILED(rv)) {
    return true;
  }

  rv = ParseHTTPSRecord(host, packet, aResult, aTTL, aAlias);
  if (NS_FAILED(rv)) {
    // ParseHTTPSRecord may leave partial data (e.g. a valid record parsed
    // before a malformed one) or a stale alias behind. Don't let the caller
    // treat that as a successful resolution.
    aResult = AsVariant(Nothing());
    aAlias = HTTPSAliasTarget{};
  }

  return true;
}

nsresult ParseHTTPSRecord(nsCString& aHost, DNSPacket& aDNSPacket,
                          TypeRecordResultType& aResult, uint32_t& aTTL,
                          HTTPSAliasTarget& aAlias) {
  nsAutoCString cname;
  nsresult rv;

  int32_t loopCount = 64;
  while (loopCount > 0 && aResult.is<Nothing>()) {
    loopCount--;
    rv = aDNSPacket.DecodeHTTPS(aHost, cname, aResult, aTTL);
    if (NS_FAILED(rv)) {
      // If we were following a target whose records are not present in this
      // response, surface it so the caller can re-query it.
      if (rv == NS_ERROR_UNKNOWN_HOST && !aAlias.mName.IsEmpty()) {
        return NS_OK;
      }
      // For any other hard error, clear the alias a previous iteration may have
      // set so the caller doesn't follow a stale target and mask the error.
      aAlias = HTTPSAliasTarget{};
      LOG("Decode failed %x", static_cast<uint32_t>(rv));
      return rv;
    }
    if (!cname.IsEmpty() && aResult.is<Nothing>()) {
      // AliasMode/CNAME target. Its records may be chained within this same
      // response; otherwise the caller re-queries aAlias.mName.
      aAlias.mFromAliasMode =
          aAlias.mFromAliasMode || aDNSPacket.CnameIsHTTPSAlias();
      aAlias.mName = cname;
      aHost = cname;
      aDNSPacket.SetOriginHost(Nothing());
      cname.Truncate();
      continue;
    }
  }

  if (aResult.is<Nothing>()) {
    if (!aAlias.mName.IsEmpty()) {
      // We resolved to an alias but its target wasn't in this response.
      return NS_OK;
    }
    LOG("Result is nothing");
    // The call succeeded, but no HTTPS records were found.
    return NS_ERROR_UNKNOWN_HOST;
  }

  // The records were found within this response, so there is no external alias
  // target left to follow.
  aAlias = HTTPSAliasTarget{};
  return NS_OK;
}

nsresult ResolveHTTPSRecord(const nsACString& aHost,
                            Maybe<nsCString> aOriginHost,
                            nsIDNSService::DNSFlags aFlags,
                            TypeRecordResultType& aResult, uint32_t& aTTL) {
  nsAutoCString host(aHost);
  // The last AliasMode (SvcPriority 0) TargetName we followed, if any.
  nsAutoCString aliasTarget;

  // Follow HTTPS AliasMode (SvcPriority 0) targets across separate lookups.
  // Recursive resolvers do not chase the alias for us, so we re-query the
  // TargetName until we get a ServiceMode RRSet or run out of aliases.
  constexpr uint32_t kMaxHTTPSAliasChain = 8;
  for (uint32_t i = 0; i < kMaxHTTPSAliasChain; i++) {
    aResult = AsVariant(Nothing());
    HTTPSAliasTarget alias;
    nsresult rv;
    if (gOverrideServiceUsed &&
        FindHTTPSRecordOverride(host, aOriginHost, aResult, aTTL, alias)) {
      // The host has an override entry; treat it as authoritative.
      rv = NS_OK;
    } else {
      rv = ResolveHTTPSRecordImpl(host, aOriginHost, aFlags, aResult, aTTL, alias);
    }

    if (NS_FAILED(rv) && rv != NS_ERROR_UNKNOWN_HOST) {
      // A hard error (e.g. a malformed response). Don't mask it by following a
      // stale alias target that a previous iteration may have left behind, and
      // make sure we don't surface a partial result.
      aResult = AsVariant(Nothing());
      return rv;
    }

    if (!aResult.is<Nothing>()) {
      return NS_OK;
    }

    // Only chase the target when an HTTPS AliasMode record led us here, either
    // in this response or earlier in the chain. A plain CNAME is resolved by
    // the recursive resolver, so the absence of an HTTPS record for its target
    // is definitive.
    if (!alias.mName.IsEmpty() &&
        !alias.mName.Equals(host, nsCaseInsensitiveCStringComparator) &&
        (alias.mFromAliasMode || !aliasTarget.IsEmpty())) {
      LOG("ResolveHTTPSRecord following alias %s => %s", host.get(),
          alias.mName.get());
      aliasTarget = alias.mName;
      host = std::move(alias.mName);
      aOriginHost = Nothing();
      continue;
    }

    // No ServiceMode HTTPS record was found for this name.
    if (!aliasTarget.IsEmpty()) {
      // RFC 9460: an HTTPS AliasMode record must be followed to its TargetName
      // even when the target has no HTTPS record of its own. Return the alias
      // record so the connection is routed to the target; Happy Eyeballs then
      // issues A/AAAA/HTTPS queries for it.
      LOG("ResolveHTTPSRecord returning AliasMode record for %s",
          aliasTarget.get());
      SVCB alias;
      alias.mSvcFieldPriority = 0;
      alias.mSvcDomainName = aliasTarget;
      CopyableTArray<SVCB> records;
      records.AppendElement(std::move(alias));
      aResult = AsVariant(std::move(records));
      return NS_OK;
    }

    return NS_ERROR_UNKNOWN_HOST;
  }

  LOG("ResolveHTTPSRecord alias chain too long");
  return NS_ERROR_UNKNOWN_HOST;
}

nsresult CreateAndResolveMockHTTPSRecord(const nsACString& aHost,
                                         const Maybe<nsCString>& aOriginHost,
                                         nsIDNSService::DNSFlags aFlags,
                                         TypeRecordResultType& aResult,
                                         uint32_t& aTTL) {
  nsCString buffer;
  buffer += '\0';
  buffer += '\0';  // 16 bit id
  buffer += 0x80;
  buffer += '\0';  // Flags
  buffer += '\0';
  buffer += '\0';  // Question count
  buffer += '\0';
  buffer += 0x1;  // Answer count
  buffer += '\0';
  buffer += '\0';
  buffer += '\0';
  buffer += '\0';

  nsresult rv = DNSPacket::EncodeHost(buffer, aHost);
  if (NS_FAILED(rv)) {
    return rv;
  }

  buffer += '\0';
  buffer += 0x41;  // TYPE 65

  buffer += '\0';
  buffer += 0x1;  // Class

  buffer += '\0';
  buffer += '\0';
  buffer += '\0';
  buffer += 0xFF;  // TTL
  buffer += '\0';
  buffer += 0x03;  // RDLENGTH
  buffer += '\0';
  buffer += 0x01;  // SvcPriority
  buffer += '\0';

  DNSPacket packet;
  packet.SetOriginHost(aOriginHost);
  nsAutoCString host(aHost);

  LOG("resolving %s\n", host.get());
  // Perform the query
  rv = packet.FillBuffer(
      [&](unsigned char response[DNSPacket::MAX_SIZE]) -> int {
        if (buffer.Length() > DNSPacket::MAX_SIZE) {
          return -1;
        }
        memcpy(response, buffer.BeginReading(), buffer.Length());
        return buffer.Length();
      });
  if (NS_FAILED(rv)) {
    return rv;
  }

  HTTPSAliasTarget alias;
  return ParseHTTPSRecord(host, packet, aResult, aTTL, alias);
}

// static
already_AddRefed<nsINativeDNSResolverOverride>
NativeDNSResolverOverride::GetSingleton() {
  return GetOverrideSingleton();
}

NS_IMPL_ISUPPORTS(NativeDNSResolverOverride, nsINativeDNSResolverOverride)

NS_IMETHODIMP NativeDNSResolverOverride::AddIPOverride(
    const nsACString& aHost, const nsACString& aIPLiteral) {
  NetAddr tempAddr;

  if (aIPLiteral.Equals("N/A"_ns)) {
    AutoWriteLock lock(mLock);
    auto& overrides = mOverrides.LookupOrInsert(aHost);
    overrides.Clear();
    return NS_OK;
  }

  if (NS_FAILED(tempAddr.InitFromString(aIPLiteral))) {
    return NS_ERROR_UNEXPECTED;
  }

  AutoWriteLock lock(mLock);
  auto& overrides = mOverrides.LookupOrInsert(aHost);
  overrides.AppendElement(tempAddr);

  return NS_OK;
}

NS_IMETHODIMP NativeDNSResolverOverride::AddHTTPSRecordOverride(
    const nsACString& aHost, const uint8_t* aData, uint32_t aLength) {
  AutoWriteLock lock(mLock);
  nsTArray<uint8_t> data(aData, aLength);
  mHTTPSRecordOverrides.InsertOrUpdate(aHost, std::move(data));

  return NS_OK;
}

NS_IMETHODIMP NativeDNSResolverOverride::SetLookupDelay(
    const nsACString& aHost, uint16_t aType, uint32_t aDelay) {
  if (aType > TYPE_HTTPS) {
    return NS_ERROR_INVALID_ARG;
  }
  AutoWriteLock lock(mLock);
  auto& delays = mDelays.LookupOrInsertWith(
      aHost, [] { return std::array<uint32_t, 4>{}; });
  delays[aType] = aDelay;
  return NS_OK;
}

void NativeDNSResolverOverride::DelayLookup(const nsACString& aHost,
                                           uint16_t aType) {
  uint32_t delay;
  {
    AutoReadLock lock(mLock);
    auto delays = mDelays.Lookup(aHost);
    if (!delays) {
      return;
    }
    delay = (*delays)[aType];
  }
  if (delay) {
    PR_Sleep(PR_MillisecondsToInterval(delay));
  }
}

NS_IMETHODIMP NativeDNSResolverOverride::SetCnameOverride(
    const nsACString& aHost, const nsACString& aCNAME) {
  if (aCNAME.IsEmpty()) {
    return NS_ERROR_UNEXPECTED;
  }

  AutoWriteLock lock(mLock);
  mCnames.InsertOrUpdate(aHost, nsCString(aCNAME));

  return NS_OK;
}

NS_IMETHODIMP NativeDNSResolverOverride::ClearHostOverride(
    const nsACString& aHost) {
  AutoWriteLock lock(mLock);
  mCnames.Remove(aHost);
  mHTTPSRecordOverrides.Remove(aHost);
  mDelays.Remove(aHost);
  auto overrides = mOverrides.Extract(aHost);
  if (!overrides) {
    return NS_OK;
  }

  overrides->Clear();
  return NS_OK;
}

NS_IMETHODIMP NativeDNSResolverOverride::ClearOverrides() {
  AutoWriteLock lock(mLock);
  mOverrides.Clear();
  mCnames.Clear();
  mHTTPSRecordOverrides.Clear();
  mDelays.Clear();
  return NS_OK;
}

}  // namespace mozilla::net
