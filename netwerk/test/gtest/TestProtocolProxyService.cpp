#include "../../base/nsProtocolProxyService.h"
#include "gtest/gtest.h"
#include "mozilla/Preferences.h"
#include "nsCOMPtr.h"
#include "ProxyUtils.h"
#include "nsNetUtil.h"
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

TEST(TestProtocolProxyService, DesktopRoutes)
{
  using namespace toolkit::system;
  ProxyEndpoint endpoint;
  ASSERT_EQ(ParseProxyEndpoint("socks5://a%40b:p%3Ass@proxy.test:1081", endpoint),
            NS_OK);
  EXPECT_TRUE(endpoint.mHost.EqualsLiteral("proxy.test"));
  EXPECT_TRUE(endpoint.mUsername.EqualsLiteral("a@b"));
  EXPECT_TRUE(endpoint.mPassword.EqualsLiteral("p:ss"));
  EXPECT_EQ(endpoint.mType, ProxyEndpoint::Type::Socks5);
  EXPECT_TRUE(endpoint.mRemoteDNS);
  EXPECT_EQ(endpoint.mPort, 1081);
  ASSERT_EQ(ParseProxyEndpoint("https://proxy.test", endpoint), NS_OK);
  EXPECT_TRUE(endpoint.mUsername.IsEmpty());
  EXPECT_TRUE(endpoint.mPassword.IsEmpty());
  EXPECT_EQ(endpoint.mPort, 443);
  EXPECT_FALSE(endpoint.mRemoteDNS);
  ASSERT_EQ(ParseProxyEndpoint("direct://", endpoint), NS_OK);
  EXPECT_EQ(endpoint.mType, ProxyEndpoint::Type::Direct);
  EXPECT_TRUE(endpoint.mHost.IsEmpty());
  EXPECT_EQ(endpoint.mPort, -1);
  EXPECT_EQ(ParseProxyEndpoint("http://user:%00@proxy.test", endpoint),
            NS_ERROR_MALFORMED_URI);
  EXPECT_EQ(ParseProxyEndpoint("http://user%0A:pass@proxy.test", endpoint),
            NS_ERROR_MALFORMED_URI);
}

TEST(TestProtocolProxyService, Proxy_Env_Vars)
{
  auto CheckProxy = [](const char* url, int32_t aExpectedPort) {
    SCOPED_TRACE(url);
    nsCOMPtr<nsIURI> uri;
    ASSERT_EQ(NS_NewURI(getter_AddRefs(uri), url), NS_OK);
    nsAutoCString scheme, host;
    int32_t port = -1;
    uri->GetScheme(scheme);
    uri->GetHost(host);
    uri->GetPort(&port);

    toolkit::system::ProxyEndpoint endpoint;
    ASSERT_EQ(
        toolkit::system::GetProxyFromEnvironment(scheme, host, port, endpoint),
        NS_OK);
    using Type = toolkit::system::ProxyEndpoint::Type;
    if (aExpectedPort == -1) {
      EXPECT_EQ(endpoint.mType, Type::Direct);
    } else {
      EXPECT_EQ(endpoint.mType, Type::Http);
      EXPECT_EQ(endpoint.mPort, aExpectedPort);
      EXPECT_TRUE(endpoint.mHost.EqualsLiteral("127.0.0.1"));
    }
  };

  // 1. HTTP Proxy
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    CheckProxy("http://example.com", 8080);
    PR_SetEnv("http_proxy=");
  }

  // 2. HTTPS Proxy
  {
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    CheckProxy("https://example.com", 8443);
    PR_SetEnv("https_proxy=");
  }

  // 3. All Proxy (fallback)
  {
    PR_SetEnv("all_proxy=http://127.0.0.1:9090");
    CheckProxy("ftp://example.com", 9090);
    PR_SetEnv("all_proxy=");
  }

  // 4. No Proxy
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("no_proxy=example.com,.test.com");

    // Matches example.com
    CheckProxy("http://example.com", -1);
    // Matches .test.com suffix
    CheckProxy("http://sub.test.com", -1);
    // Does not match
    CheckProxy("http://other.com", 8080);

    PR_SetEnv("http_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 5. No Proxy with specific port
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("no_proxy=example.com:8080");

    // Matches example.com:8080
    CheckProxy("http://example.com:8080", -1);
    // Does not match example.com on default port (80)
    CheckProxy("http://example.com", 8080);
    // Does not match example.com:9090
    CheckProxy("http://example.com:9090", 8080);

    PR_SetEnv("http_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 6. No Proxy with mixed port rules
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    PR_SetEnv("no_proxy=exact.com:9443,wildcard.com");

    // Matches exact.com:9443
    CheckProxy("https://exact.com:9443", -1);
    // Does not match exact.com on default HTTPS port
    CheckProxy("https://exact.com", 8443);
    // Does not match exact.com on a different port
    CheckProxy("https://exact.com:8443", 8443);
    // Matches wildcard.com on any port
    CheckProxy("http://wildcard.com", -1);
    CheckProxy("http://wildcard.com:8080", -1);
    CheckProxy("https://wildcard.com:443", -1);

    PR_SetEnv("http_proxy=");
    PR_SetEnv("https_proxy=");
    PR_SetEnv("no_proxy=");
  }

  // 7. WebSocket (ws -> http_proxy)
  {
    PR_SetEnv("http_proxy=http://127.0.0.1:8080");
    CheckProxy("ws://example.com", 8080);
    PR_SetEnv("http_proxy=");
  }

  // 8. WebSocket Secure (wss -> https_proxy)
  {
    PR_SetEnv("https_proxy=http://127.0.0.1:8443");
    CheckProxy("wss://example.com", 8443);
    PR_SetEnv("https_proxy=");
  }

  // 9. default port
  {
    PR_SetEnv("http_proxy=http://127.0.0.1");
    CheckProxy("http://example.com", 80);
    PR_SetEnv("http_proxy=");

    PR_SetEnv("https_proxy=http://127.0.0.1");
    CheckProxy("https://example.com", 80);
    PR_SetEnv("https_proxy=");
  }
}

}  // namespace net
}  // namespace mozilla
