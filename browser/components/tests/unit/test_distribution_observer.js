/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * Tests that distribution correctly imports preferences from distribution.ini.
 */

const TOPIC_PREFERENCES_COMPLETE = "distribution-preferences-complete";

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

add_task(async function test_preferences_observer() {
  await installDistributionIni();
  const { DistributionManagement } = ChromeUtils.importESModule(
    "moz-src:///browser/components/distribution.sys.mjs"
  );

  const complete = TestUtils.topicObserved(TOPIC_PREFERENCES_COMPLETE);
  DistributionManagement.applyCustomizations();
  await complete;
  Assert.equal(Services.prefs.getIntPref("distribution.test.int"), 777);
});
