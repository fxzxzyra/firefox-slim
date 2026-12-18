/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);
var { setTimeout } = ChromeUtils.importESModule(
  "resource://gre/modules/Timer.sys.mjs"
);

const dnsOverride = Cc["@mozilla.org/network/native-dns-override;1"].getService(
  Ci.nsINativeDNSResolverOverride
);

const HOST = "negative-refresh.example.com";
const AAAA_FLAGS = Ci.nsIDNSService.RESOLVE_DISABLE_IPV4;

function resolve(host, flags = 0) {
  return new Promise(done => {
    Services.dns.asyncResolve(
      host,
      Ci.nsIDNSService.RESOLVE_TYPE_DEFAULT,
      flags,
      -1,
      {
        onLookupComplete(request, record, status) {
          done({ record, status });
        },
        QueryInterface: ChromeUtils.generateQI(["nsIDNSListener"]),
      },
      Services.tm.currentThread,
      {}
    );
  });
}

add_setup(function setup() {
  do_get_profile();
  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", true);
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref("network.http.happy_eyeballs_enabled");
    Services.prefs.clearUserPref("network.dns.refresh_negative_addr_on_use");
    dnsOverride.clearOverrides();
    Services.dns.clearCache();
  });
});

async function primeNegativeAAAA() {
  Services.dns.clearCache();
  dnsOverride.clearHostOverride(HOST);
  dnsOverride.addIPOverride(HOST, "1.2.3.4");

  const a = await resolve(HOST, Ci.nsIDNSService.RESOLVE_DISABLE_IPV6);
  Assert.equal(a.status, Cr.NS_OK, "A lookup succeeds");
  Assert.equal(
    a.record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "1.2.3.4",
  );
  const aaaa = await resolve(HOST, AAAA_FLAGS);
  Assert.equal(
    aaaa.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "AAAA lookup is negative",
  );
}

async function useNegativeAAAA(times) {
  for (let i = 0; i < times; i++) {
    const result = await resolve(HOST, AAAA_FLAGS);
    Assert.equal(
      result.status,
      Cr.NS_ERROR_UNKNOWN_HOST,
      "cached AAAA stays negative",
    );
  }
  // Allow an unintended background refresh to become visible.
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(done => setTimeout(done, 500));
  const result = await resolve(HOST, AAAA_FLAGS);
  Assert.equal(
    result.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "negative is reused without refreshing",
  );
}

add_task(async function default_does_not_refresh_negative_on_use() {
  await primeNegativeAAAA();
  dnsOverride.addIPOverride(HOST, "::1");
  await useNegativeAAAA(4);

  const fresh = await resolve(
    HOST,
    AAAA_FLAGS | Ci.nsIDNSService.RESOLVE_BYPASS_CACHE,
  );
  Assert.equal(
    fresh.status,
    Cr.NS_OK,
    "bypassing the cache obtains the new AAAA",
  );
  Assert.equal(
    fresh.record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "::1",
  );
});

add_task(async function pref_restores_refresh_on_use() {
  Services.prefs.setBoolPref("network.dns.refresh_negative_addr_on_use", true);
  await primeNegativeAAAA();
  dnsOverride.addIPOverride(HOST, "::1");

  const cached = await resolve(HOST, AAAA_FLAGS);
  Assert.equal(
    cached.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "first use still serves the cached negative",
  );
  const fresh = await TestUtils.waitForCondition(async () => {
    const result = await resolve(HOST, AAAA_FLAGS);
    return result.status === Cr.NS_OK ? result : false;
  }, "refresh-on-use obtains the newly available AAAA");
  Assert.equal(
    fresh.record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "::1",
  );
  Services.prefs.clearUserPref("network.dns.refresh_negative_addr_on_use");
});

add_task(async function total_negative_reresolves_on_use() {
  const host = "total-negative.example.com";
  Services.dns.clearCache();
  dnsOverride.addIPOverride(host, "N/A");

  const a = await resolve(host, Ci.nsIDNSService.RESOLVE_DISABLE_IPV6);
  Assert.equal(a.status, Cr.NS_ERROR_UNKNOWN_HOST, "A lookup is negative");
  const aaaa = await resolve(host, AAAA_FLAGS);
  Assert.equal(
    aaaa.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "AAAA lookup is negative",
  );

  dnsOverride.addIPOverride(host, "::1");
  const retry = await resolve(host, AAAA_FLAGS);
  Assert.equal(
    retry.status,
    Cr.NS_OK,
    "total-negative host re-resolves instead of reusing the negative",
  );
  Assert.equal(
    retry.record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "::1",
  );
});

add_task(async function unspec_negative_is_reused() {
  const host = "unspec-negative.example.com";
  Services.dns.clearCache();
  dnsOverride.addIPOverride(host, "N/A");
  const first = await resolve(host);
  Assert.equal(
    first.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "AF_UNSPEC lookup is negative",
  );

  dnsOverride.addIPOverride(host, "127.0.0.1");
  for (let i = 0; i < 4; i++) {
    const again = await resolve(host);
    Assert.equal(
      again.status,
      Cr.NS_ERROR_UNKNOWN_HOST,
      "AF_UNSPEC lookup reuses its negative",
    );
  }
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(done => setTimeout(done, 500));
  const cached = await resolve(host);
  Assert.equal(
    cached.status,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "AF_UNSPEC does not refresh in the background",
  );

  const fresh = await resolve(host, Ci.nsIDNSService.RESOLVE_BYPASS_CACHE);
  Assert.equal(
    fresh.status,
    Cr.NS_OK,
    "bypassing the cache obtains the new address",
  );
  Assert.equal(
    fresh.record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "127.0.0.1",
  );
});
