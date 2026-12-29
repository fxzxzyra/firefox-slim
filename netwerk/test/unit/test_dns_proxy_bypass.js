/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

Services.prefs.setBoolPref("network.dns.notifyResolution", true);
registerCleanupFunction(() =>
  Services.prefs.clearUserPref("network.dns.notifyResolution")
);
var url = "ws://dnsleak.example.com";

function resolveProxy(urlSpec) {
  const pps = Cc["@mozilla.org/network/protocol-proxy-service;1"].getService(
    Ci.nsIProtocolProxyService
  );
  return new Promise((resolve, reject) => {
    pps.asyncResolve(Services.io.newURI(urlSpec), 0, {
      onProxyAvailable(request, uri, info, status) {
        if (Components.isSuccessCode(status)) {
          resolve(info);
        } else {
          reject(Components.Exception("Proxy resolution failed", status));
        }
      },
    });
  });
}

add_task(async function test_environment_route() {
  const proxy = await resolveProxy("http://dnsleak.example.com");
  Assert.equal(proxy.type, "socks");
  Assert.equal(proxy.host, "127.0.0.1");
  Assert.equal(proxy.port, 9000);
  Assert.ok(proxy.flags & Ci.nsIProxyInfo.TRANSPARENT_PROXY_RESOLVES_HOST);

  Assert.equal(await resolveProxy("http://direct.example.com"), null);

  const proxy4 = await resolveProxy("https://dnsleak.example.com");
  Assert.equal(proxy4.type, "socks4");
  Assert.equal(proxy4.port, 80);
  Assert.ok(proxy4.flags & Ci.nsIProxyInfo.TRANSPARENT_PROXY_RESOLVES_HOST);
});

var dnsRequestObserver = {
  register() {
    this.obs = Services.obs;
    this.obs.addObserver(this, "dns-resolution-request");
  },

  unregister() {
    if (this.obs) {
      this.obs.removeObserver(this, "dns-resolution-request");
    }
  },

  observe(subject, topic, data) {
    if (topic == "dns-resolution-request") {
      Assert.ok(!data.includes("dnsleak.example.com"), `no dnsleak: ${data}`);
    }
  },
};

function WSListener(closure) {
  this._closure = closure;
}
WSListener.prototype = {
  onAcknowledge() {},
  onBinaryMessageAvailable() {},
  onMessageAvailable() {},
  onServerClose() {},
  onStart() {},
  onStop() {
    dnsRequestObserver.unregister();
    this._closure();
  },
};

add_task(async function test_dns_websocket_channel() {
  dnsRequestObserver.register();

  var chan = Cc["@mozilla.org/network/protocol;1?name=ws"]
    .getService(Ci.nsIWebSocketProtocolHandler)
    .newWebSocketChannel();

  var uri = Services.io.newURI(url);
  chan.initLoadInfo(
    null, // aLoadingNode
    Services.scriptSecurityManager.createContentPrincipal(uri, {}),
    null, // aTriggeringPrincipal
    Ci.nsILoadInfo.SEC_ALLOW_CROSS_ORIGIN_SEC_CONTEXT_IS_NULL,
    Ci.nsIContentPolicy.TYPE_WEBSOCKET
  );

  await new Promise(resolve =>
    chan.asyncOpen(uri, url, {}, 0, new WSListener(resolve), null)
  );
});

add_task(async function test_dns_resolve_proxy() {
  dnsRequestObserver.register();

  let { error } = await new DNSLookup("dnsleak.example.com", {
    expectEarlyFail: true,
  });
  Assert.equal(
    error.result,
    Cr.NS_ERROR_UNKNOWN_PROXY_HOST,
    "error is NS_ERROR_UNKNOWN_PROXY_HOST"
  );
  dnsRequestObserver.unregister();
});
