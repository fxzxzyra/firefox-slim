/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// Verifies that a Happy Eyeballs channel reuses the speculative DNS prefetch
// instead of issuing duplicate per-family lookups. Both the channel prefetch
// and HE issue per-family A/AAAA lookups; since the prefetch now matches HE's
// af, HE's lookups hit the same cache key (cache hit or coalesce). Count native
// resolver cache misses to detect duplicate lookups.

const { NodeHTTP2Server } = ChromeUtils.importESModule(
  "resource://testing-common/NodeServer.sys.mjs"
);

var { setTimeout } = ChromeUtils.importESModule(
  "resource://gre/modules/Timer.sys.mjs"
);

const dnsOverride = Cc["@mozilla.org/network/native-dns-override;1"].getService(
  Ci.nsINativeDNSResolverOverride
);
let h2Server;
let misses;
const HOST = "alt1.example.com";

function missCount(family) {
  return Glean.dns.cacheMissReason.get(family, "absent").testGetValue() ?? 0;
}

function queryCount(family) {
  return missCount(family) - misses[family];
}

add_setup(async function () {
  do_get_profile();
  Services.fog.initializeFOG();
  let certdb = Cc["@mozilla.org/security/x509certdb;1"].getService(
    Ci.nsIX509CertDB
  );
  addCertFromFile(certdb, "http2-ca.pem", "CTu,u,u");

  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", true);
  // Avoid speculative connections issuing their own lookups and muddying the
  // resolver cache-miss counts.
  Services.prefs.setIntPref("network.http.speculative-parallel-limit", 0);

  h2Server = new NodeHTTP2Server();
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.http.happy_eyeballs_enabled");
    Services.prefs.clearUserPref("network.http.speculative-parallel-limit");
    Services.prefs.clearUserPref("network.dns.disableIPv6");
    dnsOverride.clearOverrides();
    Services.dns.clearCache();
    await h2Server.stop();
  });
  await h2Server.start();
  await h2Server.registerPathHandler("/", (_req, resp) => {
    resp.writeHead(200, { "Content-Type": "text/plain" });
    resp.end("ok");
  });
});

async function resetState() {
  Services.obs.notifyObservers(null, "net:cancel-all-connections");
  let nssComponent = Cc["@mozilla.org/network/ssl-tokens-cache;1"].getService(
    Ci.nsISSLTokensCache
  );
  await nssComponent.asyncClearSSLExternalAndInternalSessionCache();
  Services.dns.clearCache();
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(resolve => setTimeout(resolve, 1000));
  misses = { ipv4: missCount("ipv4"), ipv6: missCount("ipv6") };
}

function registerAnswers(aOpts = {}) {
  dnsOverride.clearHostOverride(HOST);
  dnsOverride.addIPOverride(HOST, "127.0.0.1");
  if (!aOpts.noAAAA) {
    dnsOverride.addIPOverride(HOST, "::1");
  }
  dnsOverride.setLookupDelay(
    HOST,
    Ci.nsINativeDNSResolverOverride.TYPE_IPV4,
    aOpts.aDelay ?? 0
  );
  dnsOverride.setLookupDelay(
    HOST,
    Ci.nsINativeDNSResolverOverride.TYPE_IPV6,
    aOpts.aaaaDelay ?? 0
  );
}

async function openChannel() {
  let chan = NetUtil.newChannel({
    uri: `https://${HOST}:${h2Server.port()}/`,
    loadUsingSystemPrincipal: true,
    contentPolicyType: Ci.nsIContentPolicy.TYPE_DOCUMENT,
  }).QueryInterface(Ci.nsIHttpChannel);
  chan.loadFlags = Ci.nsIChannel.LOAD_INITIAL_DOCUMENT_URI;

  let status = await new Promise(resolve => {
    chan.asyncOpen(
      new ChannelListener(
        (req, _buf) => resolve(req.status),
        null,
        CL_ALLOW_UNKNOWN_CL
      )
    );
  });
  return { chan, status };
}

// HE reuses the per-family prefetch: only one A and one AAAA lookup starts even though both the prefetch and HE issue per-family lookups.
add_task(async function test_he_reuses_prefetch() {
  await resetState();
  registerAnswers();

  let { chan, status } = await openChannel();
  Assert.equal(status, Cr.NS_OK, "request should succeed");
  Assert.equal(
    chan.QueryInterface(Ci.nsIHttpChannel).responseStatus,
    200,
    "response status should be 200"
  );

  Assert.equal(
    queryCount("ipv4"),
    1,
    "HE coalesced onto the prefetch: only one A query started"
  );
  Assert.equal(
    queryCount("ipv6"),
    1,
    "HE coalesced onto the prefetch: only one AAAA query started"
  );
});

// Per-family early start is preserved: with AAAA delayed, HE connects over the
// ready IPv4 family without waiting for IPv6, still one query per family.
add_task(async function test_early_start_preserved_with_slow_ipv6() {
  await resetState();
  registerAnswers({ aaaaDelay: 2000 });

  let { chan, status } = await openChannel();
  Assert.equal(status, Cr.NS_OK, "request should succeed via the ready family");

  let internal = chan.QueryInterface(Ci.nsIHttpChannelInternal);
  Assert.equal(
    internal.remoteAddress,
    "127.0.0.1",
    "should connect over IPv4 without waiting for the delayed IPv6 lookup"
  );

  const { error } = await new DNSLookup(HOST, {
    flags:
      Ci.nsIDNSService.RESOLVE_DISABLE_IPV4 | Ci.nsIDNSService.RESOLVE_OFFLINE,
    expectEarlyFail: true,
    originAttributes: {
      ...chan.loadInfo.originAttributes,
      partitionKey: chan.loadInfo.cookieJarSettings.partitionKey,
    },
  });
  Assert.equal(error.result, Cr.NS_ERROR_OFFLINE, "IPv6 is still pending");

  Assert.equal(
    queryCount("ipv4"),
    1,
    "only one A query started"
  );
  Assert.equal(
    queryCount("ipv6"),
    1,
    "only one AAAA query started (counted at lookup start)"
  );
});

// When IPv6 is disabled, the prefetch skips the AAAA family entirely, so no
// AAAA query is ever sent.
add_task(async function test_ipv6_disabled_skips_aaaa() {
  Services.prefs.setBoolPref("network.dns.disableIPv6", true);
  await resetState();
  registerAnswers({ noAAAA: true });

  let { status } = await openChannel();
  Assert.equal(status, Cr.NS_OK, "request should succeed");

  Assert.equal(
    queryCount("ipv6"),
    0,
    "no AAAA query should be sent when IPv6 is disabled"
  );
  Assert.equal(
    queryCount("ipv4"),
    1,
    "only one A query started"
  );

  Services.prefs.clearUserPref("network.dns.disableIPv6");
});

// Control: with Happy Eyeballs disabled the non-HE path still connects. The
// query count isn't pinned here -- the non-HE path (DnsAndConnectSocket) may
// issue a family-specific backup lookup, so the count is timing dependent.
add_task(async function test_non_he_path_unaffected() {
  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", false);
  await resetState();
  registerAnswers();

  let { status } = await openChannel();
  Assert.equal(status, Cr.NS_OK, "request should succeed on the non-HE path");

  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", true);
});
