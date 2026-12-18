/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

let nativeDNS;

add_setup(async function setup() {
  nativeDNS = await setupNativeDNS();
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref("network.dns.disableIPv6");
  });
});

// Test if IP hint addresses can be accessed as regular A/AAAA records.
add_task(async function testStoreiphint() {
  await nativeDNS.addHTTPSRecords("test.iphint.com", [
    {
      name: "test.iphint.com",
      ttl: 999,
      type: "HTTPS",
      flush: false,
      data: {
        priority: 1,
        name: "test.iphint.com",
        values: [
          { key: "alpn", value: ["h2", "h3"] },
          { key: "port", value: 8888 },
          { key: "ipv4hint", value: ["1.2.3.4", "5.6.7.8"] },
          { key: "ipv6hint", value: ["::1", "2001:db8::1"] },
        ],
      },
    },
  ]);

  let { inRecord } = await new DNSLookup("test.iphint.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
  });

  let answer = inRecord.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).records;
  Assert.equal(inRecord.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).ttl, 999);
  Assert.equal(answer[0].priority, 1);
  Assert.equal(answer[0].name, "test.iphint.com");
  Assert.equal(answer[0].values.length, 4);
  Assert.deepEqual(
    answer[0].values[0].QueryInterface(Ci.nsISVCParamAlpn).alpn,
    ["h2", "h3"],
    "got correct answer"
  );
  Assert.equal(
    answer[0].values[1].QueryInterface(Ci.nsISVCParamPort).port,
    8888,
    "got correct answer"
  );
  Assert.equal(
    answer[0].values[2].QueryInterface(Ci.nsISVCParamIPv4Hint).ipv4Hint[0]
      .address,
    "1.2.3.4",
    "got correct answer"
  );
  Assert.equal(
    answer[0].values[2].QueryInterface(Ci.nsISVCParamIPv4Hint).ipv4Hint[1]
      .address,
    "5.6.7.8",
    "got correct answer"
  );
  Assert.equal(
    answer[0].values[3].QueryInterface(Ci.nsISVCParamIPv6Hint).ipv6Hint[0]
      .address,
    "::1",
    "got correct answer"
  );
  Assert.equal(
    answer[0].values[3].QueryInterface(Ci.nsISVCParamIPv6Hint).ipv6Hint[1]
      .address,
    "2001:db8::1",
    "got correct answer"
  );

  async function verifyAnswer(domain, flags, expectedAddresses) {
    // eslint-disable-next-line no-shadow
    let { inRecord } = await new DNSLookup(domain, {
      flags,
      expectedSuccess: false,
    });
    Assert.ok(inRecord);
    inRecord.QueryInterface(Ci.nsIDNSAddrRecord);
    let addresses = [];
    while (inRecord.hasMore()) {
      addresses.push(inRecord.getNextAddrAsString());
    }
    Assert.deepEqual(addresses, expectedAddresses);
    Assert.equal(inRecord.ttl, 999);
  }

  await verifyAnswer("test.iphint.com", Ci.nsIDNSService.RESOLVE_IP_HINT, [
    "1.2.3.4",
    "5.6.7.8",
    "::1",
    "2001:db8::1",
  ]);

  await verifyAnswer(
    "test.iphint.com",
    Ci.nsIDNSService.RESOLVE_IP_HINT | Ci.nsIDNSService.RESOLVE_DISABLE_IPV4,
    ["::1", "2001:db8::1"]
  );

  await verifyAnswer(
    "test.iphint.com",
    Ci.nsIDNSService.RESOLVE_IP_HINT | Ci.nsIDNSService.RESOLVE_DISABLE_IPV6,
    ["1.2.3.4", "5.6.7.8"]
  );

  info("checking that IPv6 hints are ignored when disableIPv6 is true");
  Services.prefs.setBoolPref("network.dns.disableIPv6", true);
  await nativeDNS.addHTTPSRecords("testv6.iphint.com", [
    {
      name: "testv6.iphint.com",
      ttl: 999,
      type: "HTTPS",
      flush: false,
      data: {
        priority: 1,
        name: "testv6.iphint.com",
        values: [
          { key: "alpn", value: ["h2", "h3"] },
          { key: "port", value: 8888 },
          { key: "ipv4hint", value: ["1.2.3.4", "5.6.7.8"] },
          { key: "ipv6hint", value: ["::1", "2001:db8::1"] },
        ],
      },
    },
  ]);

  ({ inRecord } = await new DNSLookup("testv6.iphint.com", {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
  }));
  Services.prefs.setBoolPref("network.dns.disableIPv6", false);

  await verifyAnswer("testv6.iphint.com", Ci.nsIDNSService.RESOLVE_IP_HINT, [
    "1.2.3.4",
    "5.6.7.8",
  ]);

  await verifyAnswer(
    "testv6.iphint.com",
    Ci.nsIDNSService.RESOLVE_IP_HINT | Ci.nsIDNSService.RESOLVE_DISABLE_IPV6,
    ["1.2.3.4", "5.6.7.8"]
  );
});
