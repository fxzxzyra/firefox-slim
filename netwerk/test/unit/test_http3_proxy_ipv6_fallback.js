/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

var { setTimeout } = ChromeUtils.importESModule(
  "resource://gre/modules/Timer.sys.mjs"
);

const { Http3ProxyFilter, NodeHTTP2Server, NodeHTTP2ProxyServer } =
  ChromeUtils.importESModule("resource://testing-common/NodeServer.sys.mjs");

let pps = Cc["@mozilla.org/network/protocol-proxy-service;1"].getService();
const dnsOverride = Cc["@mozilla.org/network/native-dns-override;1"].getService(
  Ci.nsINativeDNSResolverOverride
);
let proxyFilter;
let proxyPort;
let proxyHost;
let serverPort;

add_setup(async function setup() {
  do_get_profile();
  registerCleanupFunction(() => {
    dnsOverride.clearOverrides();
    Services.dns.clearCache();
  });

  Services.prefs.setBoolPref("network.http.http3.enable", true);
  Services.prefs.setBoolPref(
    "network.http.http3.block_loopback_ipv6_addr",
    true
  );
  Services.prefs.setBoolPref(
    "network.http.http3.retry_different_ip_family",
    false
  );
  Services.prefs.setBoolPref("network.proxy.allow_hijacking_localhost", true);

  let proxy = new NodeHTTP2ProxyServer();
  await proxy.startWithoutProxyFilter();
  proxyPort = proxy.port();
  proxyHost = "alt2.example.com";

  dnsOverride.addIPOverride(proxyHost, "::1");
  dnsOverride.addIPOverride(proxyHost, "127.0.0.1");
  Services.dns.clearCache();

  await new DNSLookup(proxyHost, { expectedAnswer: "::1" });

  let server = new NodeHTTP2Server();
  await server.start();
  serverPort = server.port();
  info(`server port:${server.port()}`);

  // Register multiple endpoints
  await server.registerPathHandler("/concurrent1", (req, resp) => {
    resp.writeHead(200);
    resp.end("response1");
  });
  await server.registerPathHandler("/concurrent2", (req, resp) => {
    resp.writeHead(200);
    resp.end("response2");
  });
  await server.registerPathHandler("/concurrent3", (req, resp) => {
    resp.writeHead(200);
    resp.end("response3");
  });

  proxyFilter = new Http3ProxyFilter(
    proxyHost,
    proxyPort,
    0,
    "/.well-known/masque/udp/{target_host}/{target_port}/",
    ""
  );

  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.http.http3.enable");
    Services.prefs.clearUserPref(
      "network.http.http3.retry_different_ip_family"
    );
    Services.prefs.clearUserPref("network.http.speculative-parallel-limit");
    Services.prefs.clearUserPref("network.http.http3.block_loopback_ipv6_addr");
    Services.prefs.clearUserPref("network.proxy.allow_hijacking_localhost");
    await proxy.stop();
    await server.stop();
  });
});

function makeChan(url) {
  let chan = NetUtil.newChannel({
    uri: url,
    loadUsingSystemPrincipal: true,
    contentPolicyType: Ci.nsIContentPolicy.TYPE_DOCUMENT,
  }).QueryInterface(Ci.nsIHttpChannel);
  chan.loadFlags = Ci.nsIChannel.LOAD_INITIAL_DOCUMENT_URI;
  return chan;
}

function channelOpenPromise(chan, flags) {
  return new Promise(resolve => {
    function finish(req, buffer) {
      resolve([req, buffer]);
    }
    chan.asyncOpen(new ChannelListener(finish, null, flags));
  });
}

// Test if we fallback to HTTP/2 proxy when IPv6 is blocked.
add_task(async function test_fallback_with_speculative_connection() {
  Services.prefs.setIntPref("network.http.speculative-parallel-limit", 6);
  pps.registerFilter(proxyFilter, 10);

  const promises = [];
  for (let i = 1; i <= 3; i++) {
    let chan = makeChan(
      `https://alt1.example.com:${serverPort}/concurrent${i}`
    );
    promises.push(channelOpenPromise(chan, CL_IGNORE_CL | CL_ALLOW_UNKNOWN_CL));
  }

  const results = await Promise.all(promises);

  // Verify all requests succeeded with correct responses
  for (let i = 0; i < 3; i++) {
    const [req, buf] = results[i];
    Assert.equal(req.status, Cr.NS_OK);
    Assert.equal(buf, `response${i + 1}`);
  }

  pps.unregisterFilter(proxyFilter);
});

add_task(async function test_fallback_without_speculative_connection() {
  Services.prefs.setIntPref("network.http.speculative-parallel-limit", 0);

  Services.obs.notifyObservers(null, "net:cancel-all-connections");
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(resolve => setTimeout(resolve, 1000));

  pps.registerFilter(proxyFilter, 10);

  const promises = [];
  for (let i = 1; i <= 3; i++) {
    let chan = makeChan(
      `https://alt1.example.com:${serverPort}/concurrent${i}`
    );
    promises.push(channelOpenPromise(chan, CL_IGNORE_CL | CL_ALLOW_UNKNOWN_CL));
  }

  const results = await Promise.all(promises);

  // Verify all requests succeeded with correct responses
  for (let i = 0; i < 3; i++) {
    const [req, buf] = results[i];
    Assert.equal(req.status, Cr.NS_OK);
    Assert.equal(buf, `response${i + 1}`);
  }

  pps.unregisterFilter(proxyFilter);
});
