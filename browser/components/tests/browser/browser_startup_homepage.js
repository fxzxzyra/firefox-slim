/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const HOME_URL = "https://home.example.com/";
const SECOND_HOME_URL = "https://second-home.example.com/";
const VERSION_PREF = "browser.startup.lastVersion";

const browserHandler = Cc["@mozilla.org/browser/clh;1"].getService(
  Ci.nsIBrowserHandler
);

add_setup(function () {
  const { majorUpgrade, firstRunProfile } = browserHandler;
  registerCleanupFunction(() => {
    browserHandler.majorUpgrade = majorUpgrade;
    browserHandler.firstRunProfile = firstRunProfile;
  });
});

async function withStartupPrefs(prefs, task) {
  await SpecialPowers.pushPrefEnv({ set: Object.entries(prefs) });
  try {
    await task();
  } finally {
    await SpecialPowers.popPrefEnv();
  }
}

add_task(async function test_configured_startup_pages() {
  const cases = [
    { page: 0, home: HOME_URL, expected: "about:blank" },
    { page: 1, home: HOME_URL, expected: HOME_URL },
    { page: 3, home: HOME_URL, expected: HOME_URL },
    {
      page: 1,
      home: "about:blank",
      expected: "chrome://browser/content/blanktab.html",
    },
    {
      page: 1,
      home: `${HOME_URL}|${SECOND_HOME_URL}`,
      expected: `${HOME_URL}|${SECOND_HOME_URL}`,
    },
  ];

  for (const { page, home, expected } of cases) {
    await withStartupPrefs(
      {
        "browser.startup.page": page,
        "browser.startup.homepage": home,
      },
      () => {
        Assert.equal(browserHandler.getFirstWindowArgs(), expected);
        Assert.equal(browserHandler.defaultArgs, expected);
      }
    );
  }
});

add_task(async function test_new_profile_keeps_configured_homepage() {
  await withStartupPrefs(
    {
      "browser.startup.page": 1,
      "browser.startup.homepage": HOME_URL,
      [VERSION_PREF]: "",
    },
    () => {
      browserHandler.firstRunProfile = false;
      browserHandler.majorUpgrade = false;

      Assert.equal(browserHandler.getFirstWindowArgs(), HOME_URL);
      Assert.ok(browserHandler.firstRunProfile);
      Assert.ok(!browserHandler.majorUpgrade);
      Assert.equal(
        Services.prefs.getCharPref(VERSION_PREF),
        Services.appinfo.platformVersion
      );
    }
  );
});

add_task(async function test_existing_profile_startup_state() {
  for (const previousVersion of [Services.appinfo.platformVersion, "1.0"]) {
    await withStartupPrefs(
      {
        "browser.startup.page": 1,
        "browser.startup.homepage": HOME_URL,
        [VERSION_PREF]: previousVersion,
      },
      () => {
        browserHandler.firstRunProfile = false;
        browserHandler.majorUpgrade = false;

        Assert.equal(browserHandler.getFirstWindowArgs(), HOME_URL);
        Assert.ok(!browserHandler.firstRunProfile);
        Assert.equal(
          browserHandler.majorUpgrade,
          previousVersion != Services.appinfo.platformVersion
        );
        Assert.equal(
          Services.prefs.getCharPref(VERSION_PREF),
          Services.appinfo.platformVersion
        );
      }
    );
  }
});
