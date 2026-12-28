/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_feature_capabilities() {
  const features = Services.profiler.GetFeatures();
  Assert.equal(
    features.includes("power"),
    Services.appinfo.XPCOMABI.startsWith("x86_64-"),
    "Power collection is available on Linux x86_64."
  );

  const unavailableFeatures = Services.profiler
    .GetAllFeatures()
    .filter(feature => !features.includes(feature));
  for (const feature of new Set(["power", ...unavailableFeatures])) {
    await Services.profiler.StartProfiler(10000, 1, [feature], ["GeckoMain"]);
    try {
      Assert.deepEqual(
        Services.profiler.activeConfiguration.features,
        features.includes(feature) ? [feature] : [],
        "The active configuration includes only supported features."
      );
    } finally {
      await Services.profiler.StopProfiler();
    }
  }
});
