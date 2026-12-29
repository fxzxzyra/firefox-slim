#include "../../base/nsProtocolProxyService.h"
#include "gtest/gtest.h"
#include "mozilla/Preferences.h"
#include "nsCOMPtr.h"
#include "nsISystemProxySettings.h"
#include "nsNetCID.h"
#include "nsNetUtil.h"
#include "nsServiceManagerUtils.h"
#include "nsString.h"
#include "prenv.h"

namespace mozilla {
namespace net {

TEST(TestProtocolProxyService, Loopback)
{
  auto check = [](const char* aSpec, bool aExpected) {
    nsCOMPtr<nsIURI> uri;
    ASSERT_EQ(NS_NewURI(getter_AddRefs(uri), aSpec), NS_OK);
    EXPECT_EQ(nsProtocolProxyService::CanUseProxy(uri), aExpected);
  };

  constexpr auto pref = "network.proxy.allow_hijacking_localhost";
  for (bool allow : {false, true}) {
    Preferences::SetBool(pref, allow);
    check("http://127.0.0.1", allow);
    check("http://[::1]", allow);
    check("http://localhost", allow);
    check("http://intranet", true);
    check("https://example.com:8443", true);
  }
  Preferences::ClearUser(pref);
}

TEST(TestProtocolProxyService, Proxy_Env_Vars)
{
  nsCOMPtr<nsISystemProxySettings> systemProxy =
      do_GetService(NS_SYSTEMPROXYSETTINGS_CONTRACTID);
  ASSERT_TRUE(systemProxy != nullptr);

  auto CheckProxy = [&](const char* url, const char* expected) {
    nsCOMPtr<nsIURI> uri;
    ASSERT_EQ(NS_NewURI(getter_AddRefs(uri), url), NS_OK);
    nsAutoCString spec, scheme, host;
    int32_t port = -1;
    uri->GetSpec(spec);
    uri->GetScheme(scheme);
    uri->GetHost(host);
    uri->GetPort(&port);

    nsAutoCString result;
    nsresult rv = systemProxy->GetProxyForURI(spec, scheme, host, port, result);
    ASSERT_EQ(rv, NS_OK);
    // Check if result contains expected string.
    EXPECT_TRUE(result.Find(expected) != kNotFound)
        << "URL: " << url << ", Result: " << result.get()
        << ", Expected: " << expected;
  };

  // 1. HTTP Proxy
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    CheckProxy("http://example.com", "PROXY 127.0.0.1:8080");
    PR_SetEnv("http_proxy=");
  }

  // 2. HTTPS Proxy
  {
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    CheckProxy("https://example.com", "PROXY 127.0.0.1:8443");
    PR_SetEnv("https_proxy=");
  }

  // 3. All Proxy (fallback)
  {
    PR_SetEnv("all_proxy=http://127.0.0.1:9090");
    CheckProxy("ftp://example.com", "PROXY 127.0.0.1:9090");
    PR_SetEnv("all_proxy=");
  }

  // 4. No Proxy
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("no_proxy=example.com,.test.com");

    // Matches example.com
    CheckProxy("http://example.com", "DIRECT");
    // Matches .test.com suffix
    CheckProxy("http://sub.test.com", "DIRECT");
    // Does not match
    CheckProxy("http://other.com", "PROXY 127.0.0.1:8080");

    PR_SetEnv("http_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 5. No Proxy with specific port
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("no_proxy=example.com:8080");

    // Matches example.com:8080
    CheckProxy("http://example.com:8080", "DIRECT");
    // Does not match example.com on default port (80)
    CheckProxy("http://example.com", "PROXY 127.0.0.1:8080");
    // Does not match example.com:9090
    CheckProxy("http://example.com:9090", "PROXY 127.0.0.1:8080");

    PR_SetEnv("http_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 6. No Proxy with mixed port rules
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    PR_SetEnv("no_proxy=exact.com:9443,wildcard.com");

    // Matches exact.com:9443
    CheckProxy("https://exact.com:9443", "DIRECT");
    // Does not match exact.com on default HTTPS port
    CheckProxy("https://exact.com", "PROXY 127.0.0.1:8443");
    // Does not match exact.com on a different port
    CheckProxy("https://exact.com:8443", "PROXY 127.0.0.1:8443");
    // Matches wildcard.com on any port
    CheckProxy("http://wildcard.com", "DIRECT");
    CheckProxy("http://wildcard.com:8080", "DIRECT");
    CheckProxy("https://wildcard.com:443", "DIRECT");

    PR_SetEnv("http_proxy=");
    PR_SetEnv("https_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 7. WebSocket (ws -> http_proxy)
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    CheckProxy("ws://example.com", "PROXY 127.0.0.1:8080");
    PR_SetEnv("http_proxy=");
  }

  // 8. WebSocket Secure (wss -> https_proxy)
  {
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    CheckProxy("wss://example.com", "PROXY 127.0.0.1:8443");
    PR_SetEnv("https_proxy=");
  }

  // 9. default port
  {
    PR_SetEnv("http_proxy=http://127.0.0.1");
    CheckProxy("http://example.com", "PROXY 127.0.0.1");
    PR_SetEnv("http_proxy=");

    PR_SetEnv("https_proxy=http://127.0.0.1");
    CheckProxy("https://example.com", "PROXY 127.0.0.1");
    PR_SetEnv("https_proxy=");
  }
}

}  // namespace net
}  // namespace mozilla
