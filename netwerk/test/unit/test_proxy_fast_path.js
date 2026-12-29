/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const pps = Cc["@mozilla.org/network/protocol-proxy-service;1"].getService(
  Ci.nsIProtocolProxyService
);

function resolveProxy(uri = "http://www.example.com/") {
  const channel = NetUtil.newChannel({ uri, loadUsingSystemPrincipal: true });
  return new Promise(resolve => {
    pps.asyncResolve(channel, 0, {
      QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyCallback"]),
      onProxyAvailable(_req, _channel, pi, status) {
        Assert.equal(status, Cr.NS_OK);
        resolve(pi);
      },
    });
  });
}

add_task(async function test_direct_no_proxy() {
  Assert.equal(await resolveProxy(), null);
});

// With a registered proxy filter, the filter must still be invoked.
// (IsEffectivelyDirect returns false when filters are registered.)
add_task(async function test_direct_with_filter_respected() {
  let filterCalled = false;
  const filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyFilter"]),
    applyFilter(_channel, defaultProxy, callback) {
      filterCalled = true;
      // Return the default (null for DIRECT).
      callback.onProxyFilterResult(defaultProxy);
    },
  };
  pps.registerFilter(filter, 0);

  try {
    const pi = await resolveProxy();
    Assert.ok(
      filterCalled,
      "Proxy filter must be called even when proxy type is DIRECT"
    );
    Assert.equal(pi, null, "Filter returning default should still yield null");
  } finally {
    pps.unregisterFilter(filter);
  }
});

// A filter that overrides to a real proxy must be respected (not fast-pathed).
add_task(async function test_direct_filter_can_override() {
  const filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyFilter"]),
    applyFilter(_channel, _defaultProxy, callback) {
      callback.onProxyFilterResult(
        pps.newProxyInfo(
          "http",
          "myproxy.example.com",
          8080,
          "",
          "",
          0,
          0xffffffff,
          null
        )
      );
    },
  };
  pps.registerFilter(filter, 0);

  try {
    const pi = await resolveProxy();
    Assert.ok(pi, "Filter-provided proxy info should not be null");
    Assert.equal(pi.type, "http");
    Assert.equal(pi.host, "myproxy.example.com");
    Assert.equal(pi.port, 8080);
  } finally {
    pps.unregisterFilter(filter);
  }
});

add_task(async function test_default_after_unregister() {
  Assert.equal(await resolveProxy(), null);
});
