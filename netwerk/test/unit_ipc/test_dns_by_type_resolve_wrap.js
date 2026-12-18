/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* import-globals-from ../unit/head_dns_by_type.js */

function run_test() {
  setupDNSByTypeTest();
  run_test_in_child("../unit/test_dns_by_type_resolve.js");
}
