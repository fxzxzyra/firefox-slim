"use strict";

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

ChromeUtils.defineESModuleGetters(this, {
  HomePage: "resource:///modules/HomePage.sys.mjs",
  RemoteSettings: "resource://services-settings/remote-settings.sys.mjs",
  TelemetryTestUtils: "resource://testing-common/TelemetryTestUtils.sys.mjs",
  sinon: "resource://testing-common/Sinon.sys.mjs",
});

function promisePrefChanged(expectedValue) {
  return TestUtils.waitForPrefChange("browser.startup.homepage", value =>
    value.endsWith(expectedValue)
  );
}

const HOMEPAGE_EXTENSION_CONTROLLED =
  "browser.startup.homepage_override.extensionControlled";

AddonTestUtils.init(this);
AddonTestUtils.overrideCertDB();

AddonTestUtils.createAppInfo(
  "xpcshell@tests.mozilla.org",
  "XPCShell",
  "1",
  "42"
);

add_setup(async function setup() {
  const settings = RemoteSettings("hijack-blocklists");
  const get = sinon
    .stub(settings, "get")
    .resolves([{ id: "homepage-urls", matches: ["ignore=me"] }]);
  registerCleanupFunction(() => get.restore());
  await AddonTestUtils.promiseStartupManager();
});

add_task(async function test_overriding_with_ignored_url() {
  Services.prefs.setBoolPref(HOMEPAGE_EXTENSION_CONTROLLED, false);

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_specific_settings: {
        gecko: {
          id: "ignore_homepage@example.com",
        },
      },
      chrome_settings_overrides: { homepage: "https://example.com/?ignore=me" },
      name: "extension",
    },
    useAddonManager: "temporary",
  });

  await extension.startup();

  Assert.ok(HomePage.isDefault, "Should still have the default homepage");
  Assert.equal(
    Services.prefs.getBoolPref(HOMEPAGE_EXTENSION_CONTROLLED),
    false,
    "Should not be extension controlled."
  );
  TelemetryTestUtils.assertEvents(
    [
      {
        object: "ignore",
        value: "set_blocked_extension",
        extra: { webExtensionId: "ignore_homepage@example.com" },
      },
    ],
    {
      category: "homepage",
      method: "preference",
    }
  );

  await extension.unload();
});

add_task(async function test_overriding_cancelled_after_ignore_update() {
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_specific_settings: {
        gecko: {
          id: "ignore_homepage1@example.com",
        },
      },
      chrome_settings_overrides: {
        homepage: "https://example.com/?ignore1=me",
      },
      name: "extension",
    },
    useAddonManager: "temporary",
  });

  await extension.startup();

  Assert.ok(!HomePage.isDefault, "Should have overridden the new homepage");
  Assert.equal(
    Services.prefs.getBoolPref(HOMEPAGE_EXTENSION_CONTROLLED),
    true,
    "Should be extension controlled."
  );

  await RemoteSettings("hijack-blocklists").emit("sync", {
    data: {
      current: [{ id: "homepage-urls", matches: ["ignore1=me"] }],
    },
  });

  await TestUtils.waitForCondition(
    () => !Services.prefs.getBoolPref(HOMEPAGE_EXTENSION_CONTROLLED, false),
    "Should no longer be extension controlled"
  );

  Assert.ok(HomePage.isDefault, "Should have reset the homepage");

  TelemetryTestUtils.assertEvents(
    [
      {
        object: "ignore",
        value: "saved_reset",
      },
    ],
    {
      category: "homepage",
      method: "preference",
    }
  );

  await extension.unload();
});

add_task(async function test_overriding_homepage_locale() {
  Services.locale.availableLocales = ["en-US", "es-ES"];

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_specific_settings: {
        gecko: {
          id: "homepage@example.com",
        },
      },
      chrome_settings_overrides: {
        homepage: "/__MSG_homepage__",
      },
      name: "extension",
      default_locale: "en",
    },
    useAddonManager: "permanent",

    files: {
      "_locales/en/messages.json": {
        homepage: {
          message: "homepage.html",
          description: "homepage",
        },
      },

      "_locales/es_ES/messages.json": {
        homepage: {
          message: "default.html",
          description: "homepage",
        },
      },
    },
  });

  let prefPromise = promisePrefChanged("homepage.html");
  await extension.startup();
  await prefPromise;

  Assert.equal(
    HomePage.get(),
    `moz-extension://${extension.uuid}/homepage.html`,
    "Should have overridden the new homepage"
  );

  // Set the new locale now, and disable the L10nRegistry reset
  // when shutting down the addon mananger.  This allows us to
  // restart under a new locale without a lot of fuss.
  let reqLoc = Services.locale.requestedLocales;
  Services.locale.requestedLocales = ["es-ES"];

  prefPromise = promisePrefChanged("default.html");
  await AddonTestUtils.promiseShutdownManager({ clearL10nRegistry: false });
  await AddonTestUtils.promiseStartupManager();
  await extension.awaitStartup();
  await prefPromise;

  Assert.equal(
    HomePage.get(),
    `moz-extension://${extension.uuid}/default.html`,
    "Should have overridden the new homepage"
  );

  await extension.unload();

  Services.locale.requestedLocales = reqLoc;
});
