/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// Bug 2074097: with Happy Eyeballs disabled an HTTP channel resolves its host
// as AF_UNSPEC when it connects, so nsHttpChannel::MaybeStartDNSPrefetch must
// also prefetch AF_UNSPEC. A per-family (A/AAAA) prefetch uses a different DNS
// cache key (af) that the AF_UNSPEC connection lookup can't reuse, which made
// the host be resolved an extra time. This test drives a real channel through
// the prefetch + connect path and checks native resolver cache misses.

const { NodeHTTP2Server } = ChromeUtils.importESModule(
  "resource://testing-common/NodeServer.sys.mjs"
);

// Distinct hosts per case so a pooled connection or cache entry from one case
// can't satisfy the other.
const HOST_HE_OFF = "prefetch-he-off.example.com";
const HOST_HE_ON = "prefetch-he-on.example.com";
const ADDR = "127.0.0.1";
const dnsOverride = Cc["@mozilla.org/network/native-dns-override;1"].getService(
  Ci.nsINativeDNSResolverOverride
);
let server;

function openChan(url) {
  let chan = NetUtil.newChannel({
    uri: url,
    loadUsingSystemPrincipal: true,
    contentPolicyType: Ci.nsIContentPolicy.TYPE_DOCUMENT,
  }).QueryInterface(Ci.nsIHttpChannel);
  chan.loadFlags = Ci.nsIChannel.LOAD_INITIAL_DOCUMENT_URI;
  return new Promise(resolve => {
    chan.asyncOpen(
      new ChannelListener(req => resolve(req), null, CL_ALLOW_UNKNOWN_CL)
    );
  });
}

function missCount(family) {
  return Glean.dns.cacheMissReason.get(family, "absent").testGetValue() ?? 0;
}

add_setup(async function setup() {
  do_get_profile();
  Services.fog.initializeFOG();
  Services.prefs.setIntPref("network.http.speculative-parallel-limit", 0);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.http.happy_eyeballs_enabled");
    Services.prefs.clearUserPref("network.http.speculative-parallel-limit");
    dnsOverride.clearOverrides();
    Services.dns.clearCache();
    await server.stop();
  });

  let certdb = Cc["@mozilla.org/security/x509certdb;1"].getService(
    Ci.nsIX509CertDB
  );
  addCertFromFile(certdb, "http2-ca.pem", "CTu,u,u");

  server = new NodeHTTP2Server();
  await server.start(0, [HOST_HE_OFF, HOST_HE_ON]);
  await server.registerPathHandler("/", (req, resp) => {
    resp.writeHead(200, { "Content-Type": "text/plain" });
    resp.end("ok");
  });
});

async function runAndCount(host, heEnabled) {
  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", heEnabled);
  Services.dns.clearCache();
  dnsOverride.addIPOverride(host, ADDR);
  const families = ["unspec", "ipv4", "ipv6"];
  const before = families.map(missCount);

  let req = await openChan(`https://${host}:${server.port()}/`);
  Assert.equal(
    req.QueryInterface(Ci.nsIHttpChannel).responseStatus,
    200,
    `${host} request should succeed`
  );

  return families.map((family, i) => missCount(family) - before[i]);
}

// Per-family prefetches cannot satisfy an AF_UNSPEC connection lookup.
add_task(async function test_prefetch_unspec_when_he_disabled() {
  let counts = await runAndCount(HOST_HE_OFF, false);
  Assert.deepEqual(
    counts,
    [1, 0, 0],
    "one AF_UNSPEC lookup, with no unused per-family prefetches"
  );
});

add_task(async function test_perfamily_path_works_when_he_enabled() {
  await runAndCount(HOST_HE_ON, true);
});
