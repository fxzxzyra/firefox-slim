/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_toolkit_system_commonproxy_ProxyUtils_h
#define mozilla_toolkit_system_commonproxy_ProxyUtils_h

#include <string_view>

#include "nsString.h"
#include "nsTArray.h"

namespace mozilla {
namespace toolkit {
namespace system {

struct ProxyEndpoint {
  enum class Type { Direct, Http, Https, Socks4, Socks5 };
  Type mType = Type::Direct;
  nsCString mHost;
  nsCString mUsername;
  nsCString mPassword;
  int32_t mPort = -1;
  bool mRemoteDNS = false;
};

// NS_ERROR_NOT_AVAILABLE means the desktop should select the route.
nsresult GetProxyFromEnvironment(const nsACString& aScheme,
                                 const nsACString& aHost, int32_t aPort,
                                 ProxyEndpoint& aResult);
nsresult ParseProxyEndpoint(const char* aSpec, ProxyEndpoint& aResult);
nsTArray<nsCString> LookupSystemProxy(const nsCString& aURI);
bool BypassAllProxies();
bool UsesRemoteDNS(std::string_view aProxy);
bool ProxyResolvesHost(std::string_view aHost);
bool IsInNoProxyList(std::string_view aScheme, std::string_view aHost,
                     int32_t aPort, std::string_view aList);

// Returns true if any proxy-related environment variable is set
// (http_proxy, https_proxy, ws_proxy, wss_proxy, all_proxy, or uppercase
// equivalents).
bool HasProxyEnvVars();
}  // namespace system
}  // namespace toolkit
}  // namespace mozilla

#endif  // mozilla_toolkit_system_commonproxy_ProxyUtils_h
