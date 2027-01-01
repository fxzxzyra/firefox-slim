/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

/**
 * Tests that distribution customizations can be applied *after* distribution
 * bookmarks have been applied, which is the ordering used by startup
 * migration (bug 2045223).
 */

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);
const { DistributionManagement } = ChromeUtils.importESModule(
  "moz-src:///browser/components/distribution.sys.mjs"
);

const TOPIC_CUSTOMIZATION_COMPLETE = "distribution-customization-complete";

const { PlacesUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesUtils.sys.mjs"
);

add_setup(async function () {
  await installDistributionIni();
});

add_task(async function test_customizations_after_bookmarks() {
  // Startup migration applies the distribution bookmarks first, and waits for
  // them to be done, before "final-ui-startup" triggers applyCustomizations().
  await DistributionManagement.applyBookmarks();
  const bookmark = await PlacesUtils.bookmarks.fetch({
    url: "https://example.org/distribution",
  });
  Assert.equal(bookmark.parentGuid, PlacesUtils.bookmarks.menuGuid);

  let customizationComplete = TestUtils.topicObserved(
    TOPIC_CUSTOMIZATION_COMPLETE
  );

  DistributionManagement.applyCustomizations();

  await customizationComplete;

  let defaultBranch = Services.prefs.getDefaultBranch(null);
  Assert.equal(
    defaultBranch.getCharPref("distribution.id"),
    "disttest",
    "Distribution preferences were still applied"
  );
  Assert.equal(
    defaultBranch.getCharPref("distribution.test.locale"),
    "en-US",
    "Localizable distribution preferences were still applied"
  );
});
