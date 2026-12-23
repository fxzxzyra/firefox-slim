"use strict";

add_task(async function testInvalidArguments() {
  async function background() {
    const UNSUPPORTED_DATA_TYPES = ["appcache", "fileSystems", "webSQL"];

    await browser.test.assertRejects(
      browser.browsingData.remove(
        { originTypes: { protectedWeb: true } },
        { cookies: true }
      ),
      "Firefox does not support protectedWeb or extension as originTypes.",
      "Expected error received when using protectedWeb originType."
    );

    await browser.test.assertRejects(
      browser.browsingData.removeCookies({ originTypes: { extension: true } }),
      "Firefox does not support protectedWeb or extension as originTypes.",
      "Expected error received when using extension originType."
    );

    for (let dataType of UNSUPPORTED_DATA_TYPES) {
      let dataTypes = {};
      dataTypes[dataType] = true;
      browser.test.assertThrows(
        () => browser.browsingData.remove({}, dataTypes),
        /Type error for parameter dataToRemove/,
        `Expected error received when using ${dataType} dataType.`
      );
    }

    browser.test.notifyPass("invalidArguments");
  }

  let extensionData = {
    background: background,
    manifest: {
      permissions: ["browsingData"],
    },
  };

  let extension = ExtensionTestUtils.loadExtension(extensionData);
  await extension.startup();
  await extension.awaitFinish("invalidArguments");
  await extension.unload();
});

add_task(async function test_password_cleanup_with_retained_data() {
  do_get_profile();
  const { ProxyCredentials } = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/prompts/src/ProxyCredentials.sys.mjs"
  );
  Services.prefs.setBoolPref("network.proxy.autologin", true);
  registerCleanupFunction(async () => {
    Services.prefs.clearUserPref("network.proxy.autologin");
    await ProxyCredentials.clear();
  });
  await ProxyCredentials.save(
    {
      proxyInfo: { type: "http", host: "proxy.example", port: 8080 },
      loadInfo: { originAttributes: { privateBrowsingId: 0 } },
    },
    {
      flags: Ci.nsIAuthInformation.AUTH_PROXY,
      realm: "cleanup",
      authenticationScheme: "basic",
      username: "proxy-user",
      password: "proxy-secret",
      domain: "",
    }
  );
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      permissions: [
        "browsingData",
        "cookies",
        "storage",
        "http://cleanup.example/*",
      ],
    },
    async background() {
      const cookie = {
        url: "http://cleanup.example/",
        name: "cleanup",
      };
      await browser.cookies.set({ ...cookie, value: "present" });
      await browser.storage.local.set({ retained: "extension-owned" });
      const continueAfterRangeCheck = new Promise(resolve => {
        browser.test.onMessage.addListener(resolve);
      });
      await browser.browsingData.removePasswords({
        since: Date.now() + 60_000,
      });
      browser.test.sendMessage("future-range-cleared");
      await continueAfterRangeCheck;
      await browser.browsingData.removePasswords({});
      browser.test.assertEq(
        "present",
        (await browser.cookies.get(cookie)).value,
        "Password cleanup does not remove cookies"
      );
      await browser.browsingData.remove(
        { hostnames: ["cleanup.example"] },
        { cookies: true, passwords: true }
      );
      browser.test.assertEq(
        null,
        await browser.cookies.get(cookie),
        "A password request does not prevent cookie cleanup"
      );
      browser.test.assertDeepEq(
        { retained: "extension-owned" },
        await browser.storage.local.get(),
        "Browser cleanup preserves extension-owned storage"
      );
      await browser.test.assertRejects(
        browser.browsingData.removePasswords({
          originTypes: { extension: true },
        }),
        /does not support protectedWeb or extension/,
        "Password cleanup retains origin restrictions"
      );
      await browser.test.assertRejects(
        browser.browsingData.removePasswords({
          cookieStoreId: "firefox-default",
        }),
        /does not support clearing passwords with 'cookieStoreId'/,
        "Password cleanup retains container restrictions"
      );
      browser.test.notifyPass("password-cleanup");
    },
  });
  await extension.startup();
  await extension.awaitMessage("future-range-cleared");
  Assert.ok(
    await ProxyCredentials.fill(
      {
        proxyInfo: { type: "http", host: "proxy.example", port: 8080 },
        loadInfo: { originAttributes: { privateBrowsingId: 0 } },
      },
      {
        flags: Ci.nsIAuthInformation.AUTH_PROXY,
        realm: "cleanup",
        authenticationScheme: "basic",
        username: "",
        password: "",
        domain: "",
      }
    ),
    "Extension cleanup respects its time range"
  );
  extension.sendMessage("range-checked");
  await extension.awaitFinish("password-cleanup");
  Assert.ok(
    !(await IOUtils.exists(ProxyCredentials.path)),
    "Browser credential cleanup includes proxy credentials"
  );
  await extension.unload();
});
