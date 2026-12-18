/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// A zero-lifetime native answer starts in the grace period, but only a
// cache-served answer is stale. Fresh and bypassed answers must remain fresh.

const HOST = "ttl-zero.example.com";
const ADDR = "127.0.0.1";

const dnsOverride = Cc["@mozilla.org/network/native-dns-override;1"].getService(
  Ci.nsINativeDNSResolverOverride
);

function resolve(flags) {
  return new Promise((resolve, reject) => {
    let listener = {
      onLookupComplete(inRequest, inRecord, inStatus) {
        if (!Components.isSuccessCode(inStatus)) {
          reject(inStatus);
          return;
        }
        resolve(inRecord.QueryInterface(Ci.nsIDNSAddrRecord));
      },
      QueryInterface: ChromeUtils.generateQI(["nsIDNSListener"]),
    };
    Services.dns.asyncResolve(
      HOST,
      Ci.nsIDNSService.RESOLVE_TYPE_DEFAULT,
      flags,
      -1,
      listener,
      Services.tm.currentThread,
      {}
    );
  });
}

add_setup(function setup() {
  do_get_profile();
  dnsOverride.addIPOverride(HOST, ADDR);
  Services.prefs.setIntPref("network.dnsCacheExpiration", 0);
  registerCleanupFunction(() => {
    dnsOverride.clearOverrides();
    Services.dns.clearCache();
    Services.prefs.clearUserPref("network.dnsCacheExpiration");
  });
});

add_task(async function test_stale_cache_lifecycle() {
  // 1. First resolution: a fresh TTL-0 answer. It is born in the grace window,
  //    but as a freshly resolved answer it must not be reported as stale.
  let fresh = await resolve(Ci.nsIDNSService.RESOLVE_DEFAULT_FLAGS);
  Assert.equal(fresh.ttl, 0, "the native answer has zero cache lifetime");
  Assert.equal(
    fresh.fromStaleCache,
    false,
    "a freshly resolved TTL-0 answer is not stale"
  );

  // 2. Second resolution served from the grace-period cache: reported as stale.
  let cached = await resolve(Ci.nsIDNSService.RESOLVE_DEFAULT_FLAGS);
  Assert.equal(
    cached.fromStaleCache,
    true,
    "a grace-period cache hit is reported as stale"
  );

  // 3. Cache-bypassing revalidation (what Happy Eyeballs does after a stale
  //    answer): a fresh answer again, so it must not be reported as stale even
  //    though its 0 TTL once more lands it in the grace window.
  let revalidated = await resolve(Ci.nsIDNSService.RESOLVE_BYPASS_CACHE);
  Assert.equal(
    revalidated.fromStaleCache,
    false,
    "a cache-bypassing revalidation of a TTL-0 host is not stale"
  );
});
