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

const HOST = "neg-grace.example.com";
const NEG_TTL = 1;
const GRACE = 600;
let nativeDNS;

function resolve(type, flags) {
  return new Promise(done => {
    Services.dns.asyncResolve(
      HOST,
      type,
      flags | Ci.nsIDNSService.RESOLVE_WANT_RECORD_ON_ERROR,
      -1,
      {
        onLookupComplete(request, record, status) {
          done([record, status]);
        },
        QueryInterface: ChromeUtils.generateQI(["nsIDNSListener"]),
      },
      Services.tm.currentThread,
      {}
    );
  });
}

function resolveAAAA() {
  return resolve(
    Ci.nsIDNSService.RESOLVE_TYPE_DEFAULT,
    Ci.nsIDNSService.RESOLVE_DISABLE_IPV4 |
      Ci.nsIDNSService.RESOLVE_PRIORITY_MEDIUM
  );
}

function resolveHTTPS(flags = 0) {
  return resolve(
    Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
    flags | Ci.nsIDNSService.RESOLVE_PRIORITY_MEDIUM
  );
}

add_setup(async function setup() {
  nativeDNS = await setupNativeDNS();
  nativeDNS.override.addIPOverride(HOST, "1.2.3.4");
  Services.prefs.setBoolPref("network.http.happy_eyeballs_enabled", false);
  Services.prefs.setIntPref("network.dnsNegativeCacheExpiration", NEG_TTL);
  Services.prefs.setIntPref(
    "network.dns.negative_ttl_for_type_record",
    NEG_TTL,
  );
  Services.prefs.setIntPref(
    "network.dnsNegativeCacheExpirationGracePeriod",
    GRACE,
  );
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref("network.http.happy_eyeballs_enabled");
    Services.prefs.clearUserPref("network.dnsNegativeCacheExpiration");
    Services.prefs.clearUserPref("network.dns.negative_ttl_for_type_record");
    Services.prefs.clearUserPref(
      "network.dnsNegativeCacheExpirationGracePeriod",
    );
  });
});

add_task(async function test_addr_negative_served_from_grace_and_refreshed() {
  Services.dns.clearCache();
  let [, status1] = await resolveAAAA();
  Assert.equal(status1, Cr.NS_ERROR_UNKNOWN_HOST, "AAAA is initially negative");

  nativeDNS.override.addIPOverride(HOST, "::1");
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(r => setTimeout(r, NEG_TTL * 1000 + 200));

  let [stale, status2] = await resolveAAAA();
  Assert.equal(
    status2,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "stale negative served from grace",
  );
  Assert.ok(stale.QueryInterface(Ci.nsIDNSAddrRecord).fromStaleCache);

  const [record, status] = await TestUtils.waitForCondition(async () => {
    const result = await resolveAAAA();
    return result[1] === Cr.NS_OK ? result : false;
  }, "background refresh replaces the negative AAAA");
  Assert.equal(status, Cr.NS_OK, "background refresh replaced the negative");
  Assert.equal(
    record.QueryInterface(Ci.nsIDNSAddrRecord).getNextAddrAsString(),
    "::1",
    "refreshed to the new AAAA"
  );
});

add_task(async function test_type_negative_served_from_grace_no_refresh() {
  Services.dns.clearCache();
  await nativeDNS.addHTTPSRecords(HOST, []);
  let [, status1] = await resolveHTTPS();
  Assert.equal(
    status1,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "HTTPS is initially negative",
  );

  await nativeDNS.addHTTPSRecords(HOST, [
    {
      name: HOST,
      ttl: 55,
      type: "HTTPS",
      flush: false,
      data: { priority: 1, name: "native.target.example", values: [] },
    },
  ]);
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(r => setTimeout(r, NEG_TTL * 1000 + 200));

  let [stale, status2] = await resolveHTTPS();
  Assert.equal(
    status2,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "stale by-type negative served from grace",
  );
  Assert.ok(stale.QueryInterface(Ci.nsIDNSByTypeRecord).fromStaleCache);

  // Allow an unintended background refresh to become visible.
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(r => setTimeout(r, 500));
  let [, cachedStatus] = await resolveHTTPS();
  Assert.equal(
    cachedStatus,
    Cr.NS_ERROR_UNKNOWN_HOST,
    "by-type grace does not refresh",
  );

  const [fresh, freshStatus] = await resolveHTTPS(
    Ci.nsIDNSService.RESOLVE_BYPASS_CACHE,
  );
  Assert.equal(
    freshStatus,
    Cr.NS_OK,
    "bypassing grace obtains the new HTTPS answer",
  );
  Assert.equal(
    fresh.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).records[0].name,
    "native.target.example"
  );
});
