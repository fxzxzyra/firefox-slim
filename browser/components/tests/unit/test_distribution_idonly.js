/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const IDONLY_INI = `
[Global]
id=idonlytest

[Preferences]
distribution.test.idonly=true
`;

add_setup(async function () {
  await installDistributionIni(IDONLY_INI);
});

add_task(async function test_idonly_distribution() {
  let { DistributionManagement } = ChromeUtils.importESModule(
    "moz-src:///browser/components/distribution.sys.mjs"
  );

  DistributionManagement.applyCustomizations();

  let defaultBranch = Services.prefs.getDefaultBranch(null);

  Assert.equal(
    defaultBranch.getCharPref("distribution.id"),
    "idonlytest",
    "distribution.id should be set from an id-only distribution.ini"
  );

  Assert.ok(
    defaultBranch.getBoolPref("distribution.test.idonly"),
    "customization should continue past the id-only global section"
  );
});
