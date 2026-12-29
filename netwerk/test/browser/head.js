/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// DNS and address-space tests must reach their own servers directly.
function bypassProxyForHosts(...hosts) {
  const service = Cc[
    "@mozilla.org/network/protocol-proxy-service;1"
  ].getService(Ci.nsIProtocolProxyService);
  const filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyFilter"]),
    applyFilter(uri, defaultProxy, callback) {
      callback.onProxyFilterResult(
        hosts.includes(uri.host) ? null : defaultProxy
      );
    },
  };
  service.registerFilter(filter, 0);
  registerCleanupFunction(() => service.unregisterFilter(filter));
}
