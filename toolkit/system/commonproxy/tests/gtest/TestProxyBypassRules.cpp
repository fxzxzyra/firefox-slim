/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ProxyUtils.h"
#include "gtest/gtest.h"

using namespace mozilla::toolkit::system;

TEST(CommonProxy, Domains)
{
  EXPECT_TRUE(IsInNoProxyList("http", "mozilla.org", -1, " , .Mozilla.org, "));
  EXPECT_TRUE(
      IsInNoProxyList("http", "www.mozilla.org", -1, "other,mozilla.org"));
  EXPECT_TRUE(IsInNoProxyList("https", "mozilla.org", -1, "*.mozilla.org"));
  EXPECT_FALSE(IsInNoProxyList("http", "notmozilla.org", -1, "mozilla.org"));
  EXPECT_FALSE(IsInNoProxyList("http", "mozilla.org.evil", -1, "mozilla.org"));
  EXPECT_FALSE(IsInNoProxyList("http", "mozilla.org", -1, " , , "));
  EXPECT_TRUE(IsInNoProxyList("http", "mozilla.org", -1, " * "));
}

TEST(CommonProxy, Ports)
{
  EXPECT_TRUE(IsInNoProxyList("ws", "mozilla.org", -1, "mozilla.org:80"));
  EXPECT_TRUE(IsInNoProxyList("wss", "mozilla.org", -1, "mozilla.org:443"));
  EXPECT_FALSE(
      IsInNoProxyList("https", "mozilla.org", 8443, "mozilla.org:443"));
  EXPECT_TRUE(
      IsInNoProxyList("https", "mozilla.org", 8443, "mozilla.org:8443"));
  EXPECT_FALSE(IsInNoProxyList("http", "mozilla.org", -1, "mozilla.org:80x"));
}

TEST(CommonProxy, Addresses)
{
  EXPECT_FALSE(IsInNoProxyList("http", "192.168.1.1", -1, "1.1"));
  EXPECT_TRUE(IsInNoProxyList("http", "192.168.1.1", -1, "192.168.1.1/32"));
  EXPECT_TRUE(IsInNoProxyList("http", "192.168.192.1", -1, "192.168.128.0/17"));
  EXPECT_FALSE(IsInNoProxyList("http", "192.168.192.1", -1, "192.168.0.0/17"));
  EXPECT_FALSE(IsInNoProxyList("http", "192.168.1.1", -1, "192.168.1.1/33"));
  EXPECT_TRUE(IsInNoProxyList("http", "2001:db8::1", -1, "2001:DB8:0::1"));
  EXPECT_TRUE(IsInNoProxyList("https", "::1", -1, "[::1]:443"));
  EXPECT_FALSE(IsInNoProxyList("http", "::1", -1, "[::1]:443"));
  EXPECT_TRUE(IsInNoProxyList("http", "2001:db8::1", -1, "2001:db8::/64"));
  EXPECT_FALSE(IsInNoProxyList("http", "2001:db8::1", -1, "2001:db8::/128"));
  EXPECT_FALSE(IsInNoProxyList("http", "::1", -1, "::/129"));
  EXPECT_FALSE(IsInNoProxyList("http", "::1", -1, "0.0.0.0/0"));
  EXPECT_TRUE(IsInNoProxyList("http", "::1", -1, "::/0"));
}

TEST(CommonProxy, RemoteDNS)
{
  EXPECT_TRUE(UsesRemoteDNS("socks4a://proxy.example"));
  EXPECT_TRUE(UsesRemoteDNS("socks5://proxy.example:1080"));
  EXPECT_TRUE(UsesRemoteDNS("SOCKS5H://[::1]:1080"));
  EXPECT_TRUE(UsesRemoteDNS("socks://proxy.example"));
  EXPECT_FALSE(UsesRemoteDNS("socks4://proxy.example"));
  EXPECT_FALSE(UsesRemoteDNS("https://proxy.example"));
  EXPECT_FALSE(UsesRemoteDNS("socks5h://"));
}
