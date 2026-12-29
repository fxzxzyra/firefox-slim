/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);

add_task(async function test_requests_with_dns_prefetch_disabled() {
  const override = Cc["@mozilla.org/network/native-dns-override;1"].getService(
    Ci.nsINativeDNSResolverOverride
  );
  const host = "no-prefetch.example.com";
  const missingHost = "missing.no-prefetch.example.com";
  const server = new HttpServer();
  server.registerPathHandler("/", (request, response) => {
    response.write("done");
  });
  server.start(-1);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.dns.disablePrefetch");
    override.clearOverrides();
    Services.dns.clearCache();
    await new Promise(resolve => server.stop(resolve));
  });
  server.identity.add("http", host, server.identity.primaryPort);
  override.addIPOverride(host, "127.0.0.1");
  override.addIPOverride(missingHost, "N/A");
  Services.dns.clearCache();
  Services.prefs.setBoolPref("network.dns.disablePrefetch", true);

  const { error } = await new DNSLookup(host, {
    flags: Ci.nsIDNSService.RESOLVE_SPECULATE,
    expectEarlyFail: true,
  });
  Assert.equal(error.result, Cr.NS_ERROR_DNS_LOOKUP_QUEUE_FULL);

  function openChannel(name, flags) {
    const channel = NetUtil.newChannel({
      uri: `http://${name}:${server.identity.primaryPort}/`,
      loadUsingSystemPrincipal: true,
    });
    channel.loadFlags |= Ci.nsIRequest.INHIBIT_CACHING;
    return channelOpenPromise(channel, flags);
  }

  for (let i = 0; i < 2; ++i) {
    const [request, body] = await openChannel(host, CL_ALLOW_UNKNOWN_CL);
    Assert.equal(request.status, Cr.NS_OK);
    Assert.equal(body, "done");
  }

  const [failed] = await openChannel(missingHost, CL_EXPECT_FAILURE);
  Assert.equal(failed.status, Cr.NS_ERROR_UNKNOWN_HOST);
});
