"use strict";

ChromeUtils.defineESModuleGetters(this, {
  Sanitizer: "resource:///modules/Sanitizer.sys.mjs",
});

add_task(async function testSettingsProperties() {
  function background() {
    browser.test.onMessage.addListener(() => {
      browser.browsingData.settings().then(settings => {
        browser.test.sendMessage("settings", settings);
      });
    });
  }

  let extension = ExtensionTestUtils.loadExtension({
    background,
    manifest: {
      permissions: ["browsingData"],
    },
  });

  await extension.startup();

  const prefs = Services.prefs.getBranch("privacy.clearHistory.");
  registerCleanupFunction(() => {
    for (const pref of [
      "browsingHistoryAndDownloads",
      "cookiesAndStorage",
      "cache",
      "formdata",
    ]) {
      prefs.clearUserPref(pref);
    }
  });

  for (const [history, cookies, cache, formData] of [
    [true, false, true, false],
    [false, true, true, false],
    [true, false, false, true],
  ]) {
    prefs.setBoolPref("browsingHistoryAndDownloads", history);
    prefs.setBoolPref("cookiesAndStorage", cookies);
    prefs.setBoolPref("cache", cache);
    prefs.setBoolPref("formdata", formData);
    extension.sendMessage("settings");
    const settings = await extension.awaitMessage("settings");
    deepEqual(
      settings.dataToRemove,
      {
        cache,
        cookies,
        history,
        formData,
        downloads: history,
      },
      "History and downloads follow the same selection"
    );
    deepEqual(
      settings.dataRemovalPermitted,
      {
        cache: true,
        cookies: true,
        history: true,
        formData: true,
        downloads: true,
      },
      "All supported data types remain permitted"
    );
  }

  await extension.unload();
});

add_task(async function testSettingsSince() {
  const TIMESPAN_PREF = "privacy.sanitize.timeSpan";
  const TEST_DATA = {
    TIMESPAN_5MIN: Date.now() - 5 * 60 * 1000,
    TIMESPAN_HOUR: Date.now() - 60 * 60 * 1000,
    TIMESPAN_2HOURS: Date.now() - 2 * 60 * 60 * 1000,
    TIMESPAN_EVERYTHING: 0,
  };

  function background() {
    browser.test.onMessage.addListener(() => {
      browser.browsingData.settings().then(settings => {
        browser.test.sendMessage("settings", settings);
      });
    });
  }

  let extension = ExtensionTestUtils.loadExtension({
    background,
    manifest: {
      permissions: ["browsingData"],
    },
  });

  await extension.startup();

  registerCleanupFunction(() => {
    Services.prefs.clearUserPref(TIMESPAN_PREF);
  });

  for (let timespan in TEST_DATA) {
    Services.prefs.setIntPref(TIMESPAN_PREF, Sanitizer[timespan]);

    extension.sendMessage("settings");
    let settings = await extension.awaitMessage("settings");

    // Because it is based on the current timestamp, we cannot know the exact
    // value to expect for since, so allow a 10s variance.
    Assert.less(
      Math.abs(settings.options.since - TEST_DATA[timespan]),
      10000,
      "settings.options contains the expected since value."
    );
  }

  await extension.unload();
});
