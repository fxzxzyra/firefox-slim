"use strict";

const LEAVE_STORAGE_PREF = "extensions.webextensions.keepStorageOnUninstall";
const LEAVE_UUID_PREF = "extensions.webextensions.keepUuidOnUninstall";

AddonTestUtils.init(this);

add_task(async function setup() {
  Services.prefs.setBoolPref("dom.quotaManager.testing", true);
  Services.prefs.setIntPref(
    "dom.quotaManager.temporaryStorage.fixedLimit",
    100
  );
  await promiseQuotaManagerServiceReset();

  await ExtensionTestUtils.startAddonManager();
});

add_task(async function test_storage_local_set_quota_exceeded_error() {
  const EXT_ID = "test-quota-exceeded@mochi.test";

  const extensionDef = {
    manifest: {
      permissions: ["storage"],
      browser_specific_settings: { gecko: { id: EXT_ID } },
    },
    async background() {
      const data = new Array(1000 * 1024).fill("x").join("");
      await browser.test.assertRejects(
        browser.storage.local.set({ data }),
        /QuotaExceededError/,
        "Got a rejection with the expected error message"
      );
      browser.test.sendMessage("data-stored");
    },
  };

  Services.prefs.setBoolPref(LEAVE_STORAGE_PREF, true);
  Services.prefs.setBoolPref(LEAVE_UUID_PREF, true);
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref(LEAVE_STORAGE_PREF);
    Services.prefs.clearUserPref(LEAVE_UUID_PREF);
  });

  const extension = ExtensionTestUtils.loadExtension(extensionDef);

  // Check quota enforcement on first use.
  await extension.startup();
  await extension.awaitMessage("data-stored");

  await extension.unload();

  // Check quota enforcement again after restarting the extension.
  const extensionUpdated = ExtensionTestUtils.loadExtension(extensionDef);
  await extensionUpdated.startup();

  await extensionUpdated.awaitMessage("data-stored");

  await extensionUpdated.unload();

  Services.prefs.clearUserPref("dom.quotaManager.temporaryStorage.fixedLimit");
  await promiseQuotaManagerServiceClear();
});
