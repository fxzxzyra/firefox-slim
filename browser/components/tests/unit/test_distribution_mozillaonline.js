/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const MOZILLAONLINE_INI = `
[Global]
id=MozillaOnline
version=1.0
about=Mozilla Online distribution

[Preferences]
distribution.test.mozillaonline=true
`;

registerCleanupFunction(() => {
  Services.prefs.clearUserPref("distribution.mozillaonline.ignore");
  Services.fog.testResetFOG();
});

add_setup(async function () {
  Services.fog.initializeFOG();
  await installDistributionIni(MOZILLAONLINE_INI);
});

add_task(async function test_mozillaonline_distribution_ignored() {
  Services.prefs.setBoolPref("distribution.mozillaonline.ignore", true);

  // Simulate a distribution that was set in a previous session.
  Services.fog.updateDistribution("MozillaOnline");
  Assert.deepEqual(
    Services.fog.testGetDistribution(),
    { name: "MozillaOnline" },
    "distribution should be set before customizations are applied"
  );

  let { DistributionManagement } = ChromeUtils.importESModule(
    "moz-src:///browser/components/distribution.sys.mjs"
  );

  DistributionManagement.applyCustomizations();

  let defaultBranch = Services.prefs.getDefaultBranch(null);

  Assert.throws(
    () => defaultBranch.getCharPref("distribution.id"),
    /NS_ERROR_UNEXPECTED/,
    "distribution.id should not be set for mozillaonline"
  );
  Assert.throws(
    () => defaultBranch.getBoolPref("distribution.test.mozillaonline"),
    /NS_ERROR_UNEXPECTED/,
    "distribution prefs should not be applied for mozillaonline"
  );

  Assert.ok(
    Glean.distribution.mozillaonlineIgnored.testGetValue(),
    "mozillaonline_ignored should be set to true"
  );

  Assert.deepEqual(
    Services.fog.testGetDistribution(),
    { name: null },
    "distribution should be cleared when mozillaonline is ignored"
  );
});
