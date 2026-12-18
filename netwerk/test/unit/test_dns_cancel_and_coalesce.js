/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

let nativeDNS;

add_setup(async function setup() {
  nativeDNS = await setupNativeDNS();
  Services.fog.initializeFOG();
});

function missCount(family) {
  return Glean.dns.cacheMissReason.get(family, "absent").testGetValue() ?? 0;
}

add_task(async function sanity_check() {
  nativeDNS.override.clearHostOverride("example.com");
  nativeDNS.override.addIPOverride("example.com", "1.2.3.4");
  nativeDNS.override.setLookupDelay(
    "example.com",
    Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    0
  );
  // Check the native address fixture before exercising cancellation.
  await new DNSLookup("example.com", { expectedAnswer: "1.2.3.4" });
});

add_task(async function cancel_immediately() {
  nativeDNS.override.clearHostOverride("example.org");
  nativeDNS.override.addIPOverride("example.org", "2.3.4.5");
  nativeDNS.override.setLookupDelay(
    "example.org",
    Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    500
  );
  const before = missCount("unspec");
  let r1 = new DNSLookup("example.org", { expectedSuccess: false });
  let r2 = new DNSLookup("example.org", { expectedAnswer: "2.3.4.5" });
  r1.cancel();
  let { inStatus } = await r1;
  equal(inStatus, Cr.NS_ERROR_ABORT);
  await r2;
  equal(missCount("unspec"), before + 1);

  // Now we cancel both of them
  Services.dns.clearCache();
  r1 = new DNSLookup("example.org", { expectedSuccess: false });
  r2 = new DNSLookup("example.org", { expectedSuccess: false });
  r1.cancel();
  r2.cancel();
  ({ inStatus } = await r1);
  equal(inStatus, Cr.NS_ERROR_ABORT);
  ({ inStatus } = await r2);
  equal(inStatus, Cr.NS_ERROR_ABORT);
  await new Promise(resolve => do_timeout(50, resolve));
  equal(missCount("unspec"), before + 2);
});

add_task(async function cancel_delayed() {
  Services.dns.clearCache();
  nativeDNS.override.clearHostOverride("example.com");
  nativeDNS.override.addIPOverride("example.com", "1.1.1.1");
  nativeDNS.override.setLookupDelay(
    "example.com",
    Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    500
  );
  let r1 = new DNSLookup("example.com", { expectedSuccess: false });
  let r2 = new DNSLookup("example.com", { expectedAnswer: "1.1.1.1" });
  await new Promise(resolve => do_timeout(50, resolve));
  r1.cancel();
  let { inStatus } = await r1;
  equal(inStatus, Cr.NS_ERROR_ABORT);
  await r2;
});

add_task(async function cancel_after_completed() {
  Services.dns.clearCache();
  nativeDNS.override.clearHostOverride("example.com");
  nativeDNS.override.addIPOverride("example.com", "2.2.2.2");
  nativeDNS.override.setLookupDelay(
    "example.com",
    Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    0
  );
  let r1 = new DNSLookup("example.com", { expectedAnswer: "2.2.2.2" });
  await r1;
  let r2 = new DNSLookup("example.com", { expectedAnswer: "2.2.2.2" });
  // Check that cancelling r1 after it's complete does not affect r2 in any way.
  r1.cancel();
  await r2;
});

add_task(async function clearCacheWhileResolving() {
  Services.dns.clearCache();
  nativeDNS.override.clearHostOverride("example.com");
  nativeDNS.override.addIPOverride("example.com", "3.3.3.3");
  nativeDNS.override.setLookupDelay(
    "example.com",
    Ci.nsINativeDNSResolverOverride.TYPE_UNSPEC,
    500
  );
  // Check that calling clearCache does not leave the request hanging.
  let r1 = new DNSLookup("example.com", { expectedAnswer: "3.3.3.3" });
  let r2 = new DNSLookup("example.com", { expectedAnswer: "3.3.3.3" });
  Services.dns.clearCache();
  await r1;
  await r2;

  // Also check the same for HTTPS records
  await nativeDNS.addHTTPSRecords("httpsvc.com", [
    {
      name: "httpsvc.com",
      ttl: 55,
      type: "HTTPS",
      flush: false,
      data: {
        priority: 1,
        name: "test.p1.com",
        values: [{ key: "alpn", value: ["h2", "h3"] }],
      },
    },
  ]);
  nativeDNS.override.setLookupDelay(
    "httpsvc.com",
    Ci.nsINativeDNSResolverOverride.TYPE_HTTPS,
    500
  );
  const before = missCount("https");
  let r3 = new DNSLookup("httpsvc.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
  });
  let r4 = new DNSLookup("httpsvc.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
  });
  Services.dns.clearCache();
  await r3;
  await r4;
  equal(missCount("https"), before + 1);
  Services.dns.clearCache();
  await new DNSLookup("httpsvc.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
  });
  equal(missCount("https"), before + 2);
});
