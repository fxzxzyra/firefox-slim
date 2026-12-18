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
  Services.dns.clearCache();
  Services.prefs.setBoolPref("network.dns.disablePrefetch", true);

  for (let i = 0; i < 2; ++i) {
    const channel = NetUtil.newChannel({
      uri: `http://${host}:${server.identity.primaryPort}/`,
      loadUsingSystemPrincipal: true,
    }).QueryInterface(Ci.nsIHttpChannel);
    channel.loadFlags |= Ci.nsIRequest.INHIBIT_CACHING;
    const [request, body] = await new Promise(resolve => {
      channel.asyncOpen(
        new ChannelListener(
          (req, buffer) => resolve([req, buffer]),
          null,
          CL_ALLOW_UNKNOWN_CL
        )
      );
    });
    Assert.equal(request.status, Cr.NS_OK);
    Assert.equal(body, "done");
  }
});
