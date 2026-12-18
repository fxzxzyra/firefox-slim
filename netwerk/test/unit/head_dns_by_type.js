/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const DNS_BY_TYPE_HOST = "native.example";

function setupDNSByTypeTest() {
  do_get_profile();
  const override = Cc["@mozilla.org/network/native-dns-override;1"].getService(
    Ci.nsINativeDNSResolverOverride
  );
  const name = DNS_BY_TYPE_HOST.split(".").flatMap(label => [
    label.length,
    ...Array.from(label, c => c.charCodeAt(0)),
  ]);
  const response = new Uint8Array([
    0x12, 0x34, 0x81, 0x80, 0, 0, 0, 1, 0, 0, 0, 0, // One answer, no questions.
    ...name, 0,
    0, 65, 0, 1, 0, 0, 0, 60, 0, 9, // HTTPS/IN, TTL 60, RDLENGTH 9.
    0, 1, 0, 0, 3, 0, 2, 0x20, 0xfb, // Priority 1, owner target, port 8443.
  ]);
  override.addHTTPSRecordOverride(DNS_BY_TYPE_HOST, response, response.length);
  Services.prefs.setBoolPref("network.dns.native_https_query", true);
  registerCleanupFunction(() => {
    override.clearOverrides();
    Services.dns.clearCache();
    Services.prefs.clearUserPref("network.dns.native_https_query");
  });
}
