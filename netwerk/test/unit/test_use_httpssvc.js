/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { NodeHTTP2Server } = ChromeUtils.importESModule(
  "resource://testing-common/NodeServer.sys.mjs"
);

let h2Port;

const certOverrideService = Cc[
  "@mozilla.org/security/certoverride;1"
].getService(Ci.nsICertOverrideService);

let nativeDNS;
let server;
add_setup(async function setup() {
  nativeDNS = await setupNativeDNS();
  server = new NodeHTTP2Server();
  registerCleanupFunction(async () => server.stop());
  await server.start();
  h2Port = server.port();
  await server.registerPathHandler("/", (req, res) => {
    if (req.httpVersionMajor === 2) {
      res.setHeader("X-Connection-Http2", "yes");
      res.setHeader("X-Http2-StreamId", "" + req.stream.id);
    } else {
      res.setHeader("X-Connection-Http2", "no");
    }
    res.setHeader("Content-Type", "text/plain");
    res.writeHead(404);
    res.end("");
  });

  Services.prefs.setBoolPref("network.dns.upgrade_with_https_rr", true);
  Services.prefs.setBoolPref("network.dns.use_https_rr_as_altsvc", true);
  Services.prefs.setBoolPref(
    "network.dns.https_rr.check_record_with_cname",
    false
  );

  registerCleanupFunction(() => {
    certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
      false
    );
    Services.prefs.clearUserPref("network.dns.upgrade_with_https_rr");
    Services.prefs.clearUserPref("network.dns.use_https_rr_as_altsvc");
    Services.prefs.clearUserPref(
      "network.dns.https_rr.check_record_with_cname"
    );
  });
});

async function registerServiceRecords() {
  nativeDNS.override.clearHostOverride("test.httpssvc.com");
  nativeDNS.override.addIPOverride("test.httpssvc.com", "127.0.0.1");
  for (const port of [-1, 8080, 8888]) {
    const host = port === -1
      ? "test.httpssvc.com"
      : `_${port}._https.test.httpssvc.com`;
    await nativeDNS.addHTTPSRecords(host, [
      {
        name: host,
        ttl: 55,
        type: "HTTPS",
        flush: false,
        data: {
          priority: 1,
          name: "test.httpssvc.com",
          values: [
            { key: "alpn", value: "h2" },
            { key: "port", value: h2Port },
            { key: 30, value: "somelargestring" },
          ],
        },
      },
    ]);
  }
}

async function resolveHTTPS(chan) {
  chan.loadInfo.cookieJarSettings.initWithURI(chan.URI, false);
  return new DNSLookup(chan.URI.host, {
    type: Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
    port: chan.URI.port,
    originAttributes: {
      ...chan.loadInfo.originAttributes,
      partitionKey: chan.loadInfo.cookieJarSettings.partitionKey,
    },
  });
}

function makeChan(url) {
  let chan = NetUtil.newChannel({
    uri: url,
    loadUsingSystemPrincipal: true,
    contentPolicyType: Ci.nsIContentPolicy.TYPE_DOCUMENT,
  }).QueryInterface(Ci.nsIHttpChannel);
  return chan;
}

function channelOpenPromise(chan) {
  return new Promise(resolve => {
    function finish(req, buffer) {
      resolve([req, buffer]);
    }
    chan.asyncOpen(new ChannelListener(finish, null, CL_ALLOW_UNKNOWN_CL));
  });
}

// This is for testing when the HTTPSSVC record is not available when
// the transaction is added in connection manager.
add_task(async function testUseHTTPSSVCForHttpsUpgrade() {
  await registerServiceRecords();

  Services.dns.clearCache();

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );

  let chan = makeChan(`https://test.httpssvc.com:8080/`);
  let [req] = await channelOpenPromise(chan);
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    false
  );
});

class EventSinkListener {
  getInterface(iid) {
    if (iid.equals(Ci.nsIChannelEventSink)) {
      return this;
    }
    throw Components.Exception("", Cr.NS_ERROR_NO_INTERFACE);
  }
  asyncOnChannelRedirect(oldChan, newChan, flags, callback) {
    Assert.equal(oldChan.URI.hostPort, newChan.URI.hostPort);
    Assert.equal(oldChan.URI.scheme, "http");
    Assert.equal(newChan.URI.scheme, "https");
    callback.onRedirectVerifyCallback(Cr.NS_OK);
  }
}

EventSinkListener.prototype.QueryInterface = ChromeUtils.generateQI([
  "nsIInterfaceRequestor",
  "nsIChannelEventSink",
]);

// Test if the request is upgraded to https with a HTTPSSVC record.
add_task(async function testUseHTTPSSVCAsHSTS() {
  await registerServiceRecords();

  Services.dns.clearCache();

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );

  // At this time, the DataStorage is not ready, so MaybeUseHTTPSRRForUpgrade()
  // is called from the callback of NS_ShouldSecureUpgrade().
  let chan = makeChan(`http://test.httpssvc.com:80/`);
  let listener = new EventSinkListener();
  chan.notificationCallbacks = listener;

  let [req] = await channelOpenPromise(chan);

  req.QueryInterface(Ci.nsIHttpChannel);
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  // At this time, the DataStorage is ready, so MaybeUseHTTPSRRForUpgrade()
  // is called from nsHttpChannel::OnBeforeConnect().
  chan = makeChan(`http://test.httpssvc.com:80/`);
  listener = new EventSinkListener();
  chan.notificationCallbacks = listener;

  [req] = await channelOpenPromise(chan);

  req.QueryInterface(Ci.nsIHttpChannel);
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    false
  );
});

// This is for testing when the HTTPSSVC record is already available before
// the transaction is added in connection manager.
add_task(async function testUseHTTPSSVC() {
  await registerServiceRecords();

  // Do DNS resolution before creating the channel, so the HTTPSSVC record will
  // be resolved from the cache.
  let chan = makeChan(`https://test.httpssvc.com:8888`);
  await resolveHTTPS(chan);

  // We need to skip the security check, since our test cert is signed for
  // foo.example.com, not test.httpssvc.com.
  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );

  let [req] = await channelOpenPromise(chan);
  // Test if this request is done by h2.
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    false
  );
});

// Test if we can successfully fallback to the original host and port.
add_task(async function testFallback() {
  nativeDNS.override.addIPOverride("foo.example.com", "127.0.0.1");

  nativeDNS.override.addIPOverride("test.fallback.com", "127.0.0.1");
  // Use a wrong port number 8888, so this connection will be refused.
  await nativeDNS.addHTTPSRecords(`_${h2Port}._https.test.fallback.com`, [
    {
      name: `_${h2Port}._https.test.fallback.com`,
      ttl: 55,
      type: "HTTPS",
      flush: false,
      data: {
        priority: 1,
        name: "foo.example.com",
        values: [{ key: "port", value: 8888 }],
      },
    },
  ]);
  let chan = makeChan(`https://test.fallback.com:${h2Port}`);
  let { inRecord } = await resolveHTTPS(chan);

  let record = inRecord
    .QueryInterface(Ci.nsIDNSHTTPSSVCRecord)
    .GetServiceModeRecord(false, false);
  Assert.equal(record.priority, 1);
  Assert.equal(record.name, "foo.example.com");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );

  // When the connection with port 8888 failed, the correct h2Port will be used
  // to connect again.
  let [req] = await channelOpenPromise(chan);
  // Test if this request is done by h2.
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    false
  );
});

// When the origin's HTTPS record is an AliasMode record whose target has no
// HTTPS record of its own, we must still connect to the target (bug 2056195).
// Only the target has an address record, so a successful connection proves the
// alias was followed and the connection was routed to the target.
add_task(async function testConnectToAliasTargetWithoutRecord() {
  Services.dns.clearCache();

  // The HTTPS RR query for a non-default port is port-prefixed.
  let originQuery = `_${h2Port}._https.alias-origin.com`;

  // origin is an HTTPS AliasMode record pointing at the target.
  await nativeDNS.addHTTPSRecords(originQuery, [
    {
      name: originQuery,
      ttl: 55,
      type: "HTTPS",
      flush: false,
      data: { priority: 0, name: "alias-target.com", values: [] },
    },
  ]);
  // The target has no HTTPS record of its own (NODATA)...
  await nativeDNS.addHTTPSRecords("alias-target.com", []);
  nativeDNS.override.addIPOverride("alias-origin.com", "N/A");
  // ...but it does resolve to the test server's address. The origin has no
  // address record, so the connection can only succeed via the target.
  nativeDNS.override.addIPOverride("alias-target.com", "127.0.0.1");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    true
  );

  let chan = makeChan(`https://alias-origin.com:${h2Port}/`);
  let [req] = await channelOpenPromise(chan);
  // The connection succeeded over h2, i.e. we reached the target's address.
  Assert.equal(req.getResponseHeader("x-connection-http2"), "yes");

  certOverrideService.setDisableAllSecurityChecksAndLetAttackersInterceptMyData(
    false
  );
});
