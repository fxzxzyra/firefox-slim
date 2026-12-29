/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ProxyUtils.h"

#include <arpa/inet.h>
#include <charconv>
#include <cstring>
#include <string>
#include <string_view>
#include <strings.h>

#ifdef MOZ_ENABLE_LIBPROXY
extern "C" {
#  include <proxy.h>
}
#else
#  include <gio/gio.h>
#endif

#include "mozilla/Atomics.h"
#include "nsCOMPtr.h"
#include "nsEscape.h"
#include "nsIStandardURL.h"
#include "nsIURI.h"
#include "nsIURIMutator.h"
#include "nsNetCID.h"
#include "nsReadableUtils.h"
#include "prenv.h"

namespace mozilla {
namespace toolkit {
namespace system {

static bool ParseNumber(std::string_view aText, unsigned& aValue) {
  if (aText.empty()) {
    return false;
  }
  auto end = aText.data() + aText.size();
  auto result = std::from_chars(aText.data(), end, aValue);
  return result.ec == std::errc() && result.ptr == end;
}

static bool MatchesNoProxyEntry(std::string_view aHost, int32_t aPort,
                                int aFamily, const uint8_t* aAddress,
                                std::string_view aEntry) {
  if (aEntry == "*") {
    return true;
  }

  // Only bracketed IPv6 literals can carry a port.
  auto colon = aEntry.rfind(':');
  if (colon != aEntry.npos &&
      (colon == aEntry.find(':') || (colon && aEntry[colon - 1] == ']'))) {
    unsigned port;
    if (!ParseNumber(aEntry.substr(colon + 1), port) || port > 65535 ||
        int32_t(port) != aPort) {
      return false;
    }
    aEntry = aEntry.substr(0, colon);
  }

  auto slash = aEntry.find('/');
  auto name = aEntry.substr(0, slash);
  if (name.starts_with('[') && name.ends_with(']')) {
    name = name.substr(1, name.size() - 2);
    if (name.find(':') == name.npos) {
      return false;
    }
  }

  if (aFamily != AF_UNSPEC) {
    uint8_t network[16];
    unsigned width = aFamily == AF_INET ? 32 : 128;
    unsigned bits = width;
    if (slash != aEntry.npos &&
        (!ParseNumber(aEntry.substr(slash + 1), bits) || bits > width)) {
      return false;
    }
    if (inet_pton(aFamily, std::string(name).c_str(), network) != 1) {
      return false;
    }
    unsigned bytes = bits / 8;
    unsigned tail = bits % 8;
    return !memcmp(aAddress, network, bytes) &&
           (!tail ||
            (aAddress[bytes] >> (8 - tail)) == (network[bytes] >> (8 - tail)));
  }

  if (slash != aEntry.npos) {
    return false;
  }
  if (name.starts_with("*.")) {
    name.remove_prefix(2);
  } else if (name.starts_with('.')) {
    name.remove_prefix(1);
  }
  if (name.empty() || name.size() > aHost.size()) {
    return false;
  }
  auto offset = aHost.size() - name.size();
  return (!offset || aHost[offset - 1] == '.') &&
         !strncasecmp(aHost.data() + offset, name.data(), name.size());
}

bool IsInNoProxyList(std::string_view aScheme, std::string_view aHost,
                     int32_t aPort, std::string_view aList) {
  if (aPort == -1) {
    if (aScheme == "http" || aScheme == "ws") {
      aPort = 80;
    } else if (aScheme == "https" || aScheme == "wss") {
      aPort = 443;
    } else if (aScheme == "ftp") {
      aPort = 21;
    }
  }

  uint8_t address[16];
  int family = aHost.find(':') == aHost.npos ? AF_INET : AF_INET6;
  if (inet_pton(family, std::string(aHost).c_str(), address) != 1) {
    family = AF_UNSPEC;
  }

  constexpr auto separators = ", \t\r\n";
  while (!aList.empty()) {
    auto start = aList.find_first_not_of(separators);
    if (start == aList.npos) {
      break;
    }
    aList.remove_prefix(start);
    auto entry = aList.substr(0, aList.find_first_of(separators));
    if (MatchesNoProxyEntry(aHost, aPort, family, address, entry)) {
      return true;
    }
    aList.remove_prefix(entry.size());
  }
  return false;
}

bool UsesRemoteDNS(std::string_view aProxy) {
  for (auto prefix : {"socks://", "socks4a://", "socks5://", "socks5h://"}) {
    auto length = strlen(prefix);
    if (aProxy.size() > length && !strncasecmp(aProxy.data(), prefix, length)) {
      return true;
    }
  }
  return false;
}

static const char* GetEnvRetryUppercase(const nsCString& aEnv) {
  nsAutoCString env(aEnv);
  const char* proxyVal = PR_GetEnv(env.get());
  if (proxyVal) {
    return proxyVal;
  }
  ToUpperCase(env);
  proxyVal = PR_GetEnv(env.get());
  return proxyVal;
}

bool ProxyResolvesHost(std::string_view aHost) {
  if (!HasProxyEnvVars()) {
    return false;
  }
  for (const auto& name : {"http_proxy"_ns, "https_proxy"_ns, "ws_proxy"_ns,
                           "wss_proxy"_ns, "all_proxy"_ns}) {
    const char* proxy = GetEnvRetryUppercase(name);
    if (proxy && UsesRemoteDNS(proxy)) {
      const char* bypass = GetEnvRetryUppercase("no_proxy"_ns);
      return !bypass || !IsInNoProxyList("", aHost, -1, bypass);
    }
  }
  return false;
}

nsresult ParseProxyEndpoint(const char* aSpec, ProxyEndpoint& aResult) {
  aResult = {};
  if (!strcmp(aSpec, "direct://")) {
    return NS_OK;
  }
  // Parse the authority without dispatching to a protocol handler. SOCKS
  // endpoints are not loadable URLs. Never forward userinfo in a route.
  nsAutoCString spec(aSpec);
  if (spec.Find("://") == kNotFound) {
    spec.InsertLiteral("http://", 0);
  }
  // Keep credentials out of the URI passed to the URL parser.
  std::string_view url = spec;
  const auto start = url.find("://") + 3;
  auto authority = url.substr(start);
  authority = authority.substr(0, authority.find_first_of("/?#"));
  if (authority.find('\\') != std::string_view::npos) {
    return NS_ERROR_MALFORMED_URI;
  }
  if (auto at = authority.rfind('@'); at != std::string_view::npos) {
    auto info = authority.substr(0, at);
    auto colon = info.find(':');
    auto decode = [](std::string_view value, nsCString& result) {
      result.Assign(value.data(), value.size());
      NS_UnescapeURL(result);
      std::string_view decoded = result;
      return decoded.find_first_of("\r\n\0", 0, 3) == std::string_view::npos;
    };
    if (!decode(info.substr(0, colon), aResult.mUsername) ||
        aResult.mUsername.IsEmpty() ||
        (colon != std::string_view::npos &&
         !decode(info.substr(colon + 1), aResult.mPassword))) {
      return NS_ERROR_MALFORMED_URI;
    }
    spec.Cut(start, at + 1);
  }
  nsCOMPtr<nsIURI> uri;
  nsresult rv = NS_MutateURI(NS_STANDARDURLMUTATOR_CONTRACTID)
                    .Apply(&nsIStandardURLMutator::Init,
                           nsIStandardURL::URLTYPE_AUTHORITY, -1, spec, nullptr,
                           nullptr, nullptr)
                    .Finalize(uri);
  NS_ENSURE_SUCCESS(rv, rv);
  rv = uri->GetAsciiHost(aResult.mHost);
  NS_ENSURE_SUCCESS(rv, rv);
  if (aResult.mHost.IsEmpty()) {
    return NS_ERROR_MALFORMED_URI;
  }
  rv = uri->GetPort(&aResult.mPort);
  NS_ENSURE_SUCCESS(rv, rv);

  using Type = ProxyEndpoint::Type;
  int32_t defaultPort = 1080;
  if (uri->SchemeIs("http")) {
    aResult.mType = Type::Http;
    defaultPort = 80;
  } else if (uri->SchemeIs("https")) {
    aResult.mType = Type::Https;
    defaultPort = 443;
  } else if (uri->SchemeIs("socks4") || uri->SchemeIs("socks4a")) {
    aResult.mType = Type::Socks4;
    aResult.mRemoteDNS = uri->SchemeIs("socks4a");
  } else if (UsesRemoteDNS(spec)) {
    aResult.mType = Type::Socks5;
    aResult.mRemoteDNS = true;
  } else {
    return NS_ERROR_UNKNOWN_PROTOCOL;
  }
  if (aResult.mPort == -1) {
    aResult.mPort = defaultPort;
  }
  return NS_OK;
}

nsresult GetProxyFromEnvironment(const nsACString& aScheme,
                                 const nsACString& aHost, int32_t aPort,
                                 ProxyEndpoint& aResult) {
  aResult = {};
  const char* bypass = GetEnvRetryUppercase("no_proxy"_ns);
  if (bypass && IsInNoProxyList(aScheme, aHost, aPort, bypass)) {
    return NS_OK;
  }
  nsAutoCString envVar;
  envVar.Append(aScheme);
  envVar.AppendLiteral("_proxy");
  const char* proxyVal = GetEnvRetryUppercase(envVar);
  if (!proxyVal && aScheme == "ws") {
    proxyVal = GetEnvRetryUppercase("http_proxy"_ns);
  } else if (!proxyVal && aScheme == "wss") {
    proxyVal = GetEnvRetryUppercase("https_proxy"_ns);
  }
  if (!proxyVal) {
    proxyVal = GetEnvRetryUppercase("all_proxy"_ns);
  }
  if (!proxyVal || !*proxyVal) {
    return NS_ERROR_NOT_AVAILABLE;
  }
  return ParseProxyEndpoint(proxyVal, aResult);
}

nsTArray<nsCString> LookupSystemProxy(const nsCString& aURI) {
  // Desktop resolvers may evaluate automatic configuration or use D-Bus.
  // Only call them on a worker, with the destination origin.
  nsTArray<nsCString> routes;
#ifdef MOZ_ENABLE_LIBPROXY
  auto* factory = px_proxy_factory_new();
  if (!factory) {
    return routes;
  }
  char** proxies = px_proxy_factory_get_proxies(factory, aURI.get());
#else
  auto* resolver = g_proxy_resolver_get_default();
  char** proxies =
      g_proxy_resolver_lookup(resolver, aURI.get(), nullptr, nullptr);
#endif
  if (proxies) {
    for (char** proxy = proxies; *proxy; ++proxy) {
      routes.AppendElement(nsCString(*proxy));
    }
#ifdef MOZ_ENABLE_LIBPROXY
    px_proxy_factory_free_proxies(proxies);
#else
    g_strfreev(proxies);
#endif
  }
#ifdef MOZ_ENABLE_LIBPROXY
  px_proxy_factory_free(factory);
#endif
  return routes;
}

bool BypassAllProxies() {
  const char* bypass = GetEnvRetryUppercase("no_proxy"_ns);
  return bypass && !strcmp(bypass, "*");
}

bool HasProxyEnvVars() {
  // Environment variables don't change after process start, so cache the
  // result to avoid repeated PR_GetEnv calls on every proxy resolution.
  // Two threads racing on the first call will both compute the same result
  // and both write it — benign double-initialization.
  static mozilla::Atomic<int32_t> sCached{-1};
  if (sCached >= 0) {
    return !!sCached;
  }
  bool result = false;
  for (const auto& var : {"http_proxy"_ns, "https_proxy"_ns, "ws_proxy"_ns,
                          "wss_proxy"_ns, "all_proxy"_ns}) {
    const char* val = GetEnvRetryUppercase(var);
    if (val && val[0]) {
      result = true;
      break;
    }
  }
  sCached = result ? 1 : 0;
  return result;
}

}  // namespace system
}  // namespace toolkit
}  // namespace mozilla
