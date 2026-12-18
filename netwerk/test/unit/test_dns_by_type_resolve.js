/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* import-globals-from head_dns_by_type.js */

add_setup(function setup() {
  if (runningInParent) {
    setupDNSByTypeTest();
  }
});

add_task(async function testHTTPSResolve() {
  const { record, status } = await new Promise(resolve => {
    Services.dns.asyncResolve(
      DNS_BY_TYPE_HOST,
      Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC,
      0,
      -1,
      {
        onLookupComplete(_request, record, status) {
          resolve({ record, status });
        },
      },
      Services.tm.currentThread
    );
  });
  Assert.equal(status, Cr.NS_OK);
  Assert.equal(
    record.QueryInterface(Ci.nsIDNSByTypeRecord).type,
    Ci.nsIDNSService.RESOLVE_TYPE_HTTPSSVC
  );
  const records = record.QueryInterface(Ci.nsIDNSHTTPSSVCRecord).records;
  Assert.equal(records.length, 1);
  Assert.equal(records[0].name, DNS_BY_TYPE_HOST);
  Assert.equal(records[0].values[0].QueryInterface(Ci.nsISVCParamPort).port, 8443);
});
