/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * Tests that DistributionCustomizer correctly caches the existence
 * of the distribution.ini file and just rechecks it after a version
 * update.
 */

const PREF_CACHED_FILE_EXISTENCE = "distribution.iniFile.exists.value";
const PREF_CACHED_FILE_APPVERSION = "distribution.iniFile.exists.appversion";

const { DistributionCustomizer } = ChromeUtils.importESModule(
  "moz-src:///browser/components/distribution.sys.mjs"
);

add_task(async function test_distribution_cache_across_startups() {
  Services.prefs.clearUserPref(PREF_CACHED_FILE_APPVERSION);
  Services.prefs.clearUserPref(PREF_CACHED_FILE_EXISTENCE);
  const path = await installDistributionIni();
  const defaults = Services.prefs.getDefaultBranch(null);
  new DistributionCustomizer().applyPrefDefaults();
  Assert.equal(defaults.getIntPref("distribution.test.int"), 777);

  await IOUtils.remove(path);
  // The first startup encounters a stale positive entry. The next caches absence.
  new DistributionCustomizer().applyPrefDefaults();
  new DistributionCustomizer().applyPrefDefaults();
  await IOUtils.writeUTF8(
    path,
    `[Global]
id=updated
[Preferences]
distribution.test.int=888
`
  );
  new DistributionCustomizer().applyPrefDefaults();
  Assert.equal(
    defaults.getIntPref("distribution.test.int"),
    777,
    "The cached absence holds until an update"
  );

  Services.prefs.setStringPref(PREF_CACHED_FILE_APPVERSION, "older version");
  new DistributionCustomizer().applyPrefDefaults();
  Assert.equal(
    defaults.getIntPref("distribution.test.int"),
    888,
    "The updated application discovers the new file"
  );
});
