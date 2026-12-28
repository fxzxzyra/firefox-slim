/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { PluralForm } = require("resource://devtools/shared/plural-form.js");

function run_test() {
  const origAvLocales = Services.locale.availableLocales;
  const origRequestedLocales = Services.locale.requestedLocales;
  registerCleanupFunction(() => {
    Services.locale.availableLocales = origAvLocales;
    Services.locale.requestedLocales = origRequestedLocales;
  });

  Services.locale.availableLocales = ["ja", "en-US"];
  Services.locale.requestedLocales = ["ja"];
  PluralForm.init();

  Assert.equal(PluralForm.numForms(), 1);
  Assert.equal(PluralForm.get(2, "件;other"), "件");
}
