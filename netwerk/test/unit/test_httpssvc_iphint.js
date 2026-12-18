/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { NodeHTTP2Server } = ChromeUtils.importESModule(
  "resource://testing-common/NodeServer.sys.mjs"
);

let h2Port;
let server;
let nativeDNS;

const certOverrideService = Cc[
  "@mozilla.org/security/certoverride;1"
].getService(Ci.nsICertOverrideService);

add_setup(async function setup() {
  nativeDNS = await setupNativeDNS();
  server = new NodeHTTP2Server();
  registerCleanupFunction(() => server.stop());
  await server.start();
  h2Port = server.port();
  await server.registerPathHandler("/server-timing", (req, res) => {
    if (req.httpVersionMajor === 2) {
      res.setHeader("X-Connection-Http2", "yes");
      res.setHeader("X-Http2-StreamId", "" + req.stream.id);
    } else {
      res.setHeader("X-Connection-Http2", "no");
    }

    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Content-Length", "12");
    res.setHeader("Trailer", "Server-Timing");
    res.setHeader(
      "Server-Timing",
      "metric; dur=123.4; desc=description, metric2; dur=456.78; desc=description1"
    );
    res.write("data reached");
    res.addTrailers({
      "Server-Timing":
        "metric3; dur=789.11; desc=description2, metric4; dur=1112.13; desc=description3",
    });
    res.end();
  });
  Services.prefs.setBoolPref("network.dns.upgrade_with_https_rr", true);
  Services.prefs.setBoolPref("network.dns.use_https_rr_as_altsvc", true);
  Services.prefs.setBoolPref(
    "network.dns.https_rr.check_record_with_cname",
    false
  );

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );
  registerCleanupFunction(() => {
    certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
      false
    );
    Services.prefs.clearUserPref("network.dns.upgrade_with_https_rr");
    Services.prefs.clearUserPref("network.dns.use_https_rr_as_altsvc");
    Services.prefs.clearUserPref("network.dns.disablePrefetch");
    Services.prefs.clearUserPref(
      "network.dns.https_rr.check_record_with_cname"
    );
  });
});

function makeChan(url) {
  let chan = NetUtil.newChannel({
    uri: url,
    loadUsingSystemPrincipal: true,
    contentPolicyType: Ci.nsIContentPolicy.TYPE_DOCUMENT,
  }).QueryInterface(Ci.nsIHttpChannel);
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

// Test if we can connect to the server with the IP hint address.
add_task(async function testConnectionWithiphint() {
  Services.dns.clearCache();
  nativeDNS.override.addIPOverride("test.iphint.com", "N/A");
  await nativeDNS.addHTTPSRecords("_8080._https.test.iphint.com", [
    {
      name: "_8080._https.test.iphint.com",
      type: "HTTPS",
      ttl: 55,
      data: {
        priority: 1,
        name: ".",
        values: [
          { key: "alpn", value: "h2" },
          { key: "port", value: h2Port },
          { key: "ipv4hint", value: "127.0.0.1" },
        ],
      },
    },
  ]);
  const { inRecord } = await new DNSLookup("test.iphint.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
    port: 8080,
  });
  Assert.equal(
    inRecord.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).records[0].name,
    "test.iphint.com",
    "a root service target uses the origin host without the port prefix"
  );

  // Resolving test.iphint.com should be failed.
  let { inStatus } = await new DNSLookup("test.iphint.com", {
    expectedSuccess: false,
  });
  Assert.equal(
    inStatus,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "status is NS_ERROR_UNKNOWN_HOST"
  );

  // Keep address lookups pending while HE connects using the hint.
  if (Services.prefs.getBoolPref("network.http.happy_eyeballs_enabled", false)) {
    for (const type of [
      Ci.nsINativeDNSResolverOverride.TYPE_IPV4,
      Ci.nsINativeDNSResolverOverride.TYPE_IPV6,
      Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    ]) {
      nativeDNS.override.setLookupDelay("test.iphint.com", type, 1000);
    }
  }

  // The connection should be succeeded since the IP hint is 127.0.0.1.
  let chan = makeChan(`http://test.iphint.com:8080/server-timing`);
  // Note that the partitionKey stored in DNS cache would be
  // "%28https%2Ciphint.com%29". The http request to test.iphint.com will be
  // upgraded to https and the ip hint address will be used by the https
  // request in the end.
  let [req] = await channelOpenPromise(chan);
  req.QueryInterface(Ci.nsIHttpChannel);
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");
});

// Test the case that we failed to use IP Hint address because DNS cache
// is bypassed.
// Happy Eyeballs state machine stores the IP hint address from HTTPS RR,
// so NS_HTTP_REFRESH_DNS has no effect here.
add_task(
  {
    pref_set: [["network.http.happy_eyeballs_enabled", false]],
  },
  async function testiphintWithFreshDNS() {
    nativeDNS.override.addIPOverride("test.iphint.org", "N/A");
    nativeDNS.override.addIPOverride("svc.iphint.net", "N/A");

    // To make sure NS_HTTP_REFRESH_DNS not be cleared.
    Services.prefs.setBoolPref("network.dns.disablePrefetch", true);

    await nativeDNS.addHTTPSRecords("test.iphint.org", [
      {
        name: "test.iphint.org",
        ttl: 55,
        type: "HTTPS",
        flush: false,
        data: {
          priority: 0,
          name: "svc.iphint.net",
          values: [],
        },
      },
    ]);

    await nativeDNS.addHTTPSRecords("svc.iphint.net", [
      {
        name: "svc.iphint.net",
        ttl: 55,
        type: "HTTPS",
        flush: false,
        data: {
          priority: 1,
          name: "svc.iphint.net",
          values: [
            { key: "alpn", value: "h2" },
            { key: "port", value: h2Port },
            { key: "ipv4hint", value: "127.0.0.1" },
          ],
        },
      },
    ]);

    let { inRecord } = await new DNSLookup("test.iphint.org", {
      type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
    });

    let answer = inRecord.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).records;
    Assert.equal(answer[0].priority, 1);
    Assert.equal(answer[0].name, "svc.iphint.net");

    let chan = makeChan(`https://test.iphint.org/server-timing`);
    chan.loadFlags |= Ci.nsIRequest.LOAD_FRESH_CONNECTION;
    let [req] = await channelOpenPromise(
      chan,
      CL_EXPECT_FAILURE | CL_ALLOW_UNKNOWN_CL
    );
    // Failed because there no A record for "svc.iphint.net".
    Assert.equal(req.status, Cr.NS_ERROR_UNKNOWN_HOST);

    nativeDNS.override.addIPOverride("svc.iphint.net", "127.0.0.1");

    chan = makeChan(`https://test.iphint.org/server-timing`);
    chan.loadFlags |= Ci.nsIRequest.LOAD_FRESH_CONNECTION;
    [req] = await channelOpenPromise(chan);
    Assert.equal(req.protocolVersion, "h2");
    let internal = req.QueryInterface(Ci.nsIHttpChannelInternal);
    Assert.equal(internal.remotePort, h2Port);
  }
);
