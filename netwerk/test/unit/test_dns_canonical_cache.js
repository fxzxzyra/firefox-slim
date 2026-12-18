"use strict";

const canonicalOverride = Cc[
  "@mozilla.org/network/native-dns-override;1"
].getService(Ci.nsINativeDNSResolverOverride);

add_setup(function setup() {
  do_get_profile();
  Services.prefs.setBoolPref("network.dns.always_ai_canonname", true);
  Services.prefs.setBoolPref("network.dns.disableIPv6", true);
  registerCleanupFunction(() => {
    canonicalOverride.clearOverrides();
    Services.dns.clearCache();
    Services.prefs.clearUserPref("network.dns.always_ai_canonname");
    Services.prefs.clearUserPref("network.dns.disableIPv6");
  });
});

add_task(async function test_canonical_flag() {
  canonicalOverride.addIPOverride("testdomain.com", "5.5.5.5");
  await new DNSLookup("testdomain.com", {
    expectedAnswer: "5.5.5.5",
    flags: Ci.nsIDNSService.RESOLVE_CANONICAL_NAME,
  });

  canonicalOverride.clearHostOverride("testdomain.com");
  canonicalOverride.addIPOverride("testdomain.com", "1.1.1.1");

  // A speculative query must reuse the cached canonical-name result.
  await new DNSLookup("testdomain.com", {
    expectedAnswer: "5.5.5.5",
    flags: Ci.nsIDNSService.RESOLVE_SPECULATE,
  });

  Services.dns.clearCache();
  await new DNSLookup("testdomain.com", {
    expectedAnswer: "1.1.1.1",
    flags: Ci.nsIDNSService.RESOLVE_SPECULATE,
  });
});
