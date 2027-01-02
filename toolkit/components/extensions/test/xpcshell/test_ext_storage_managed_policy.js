"use strict";

const { EnterprisePolicyTesting } = ChromeUtils.importESModule(
  "resource://testing-common/EnterprisePolicyTesting.sys.mjs"
);

// Load policy engine
Services.policies; // eslint-disable-line no-unused-expressions

AddonTestUtils.init(this);

add_task(async function test_storage_managed_policy() {
  await ExtensionTestUtils.startAddonManager();

  await EnterprisePolicyTesting.setupPolicyEngineWithJson({
    policies: {
      "3rdparty": {
        Extensions: {
          "test-storage-managed-policy@mozilla.com": {
            string: "value",
          },
        },
      },
    },
  });

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_specific_settings: {
        gecko: { id: "test-storage-managed-policy@mozilla.com" },
      },
      permissions: ["storage"],
    },

    async background() {
      try {
        const managed = browser.storage.managed;
        browser.test.assertDeepEq(
          { string: "value" },
          await managed.get("string")
        );
        browser.test.assertDeepEq(
          { string: "value", missing: false },
          await managed.get({ string: "default", missing: false })
        );
        browser.test.notifyPass();
      } catch (error) {
        browser.test.notifyFail(String(error));
      }
    },
  });

  await extension.startup();
  await extension.awaitFinish();
  await extension.unload();
});
