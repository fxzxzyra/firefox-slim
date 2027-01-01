"use strict";

// Load lazy so we create the app info first.
ChromeUtils.defineESModuleGetters(this, {
  PageActions: "resource:///modules/PageActions.sys.mjs",
});

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

const { createAppInfo, promiseShutdownManager, promiseStartupManager } =
  AddonTestUtils;

AddonTestUtils.init(this);
AddonTestUtils.overrideCertDB();

createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "1", "58");

add_task(async function testAppShutdown() {
  let extensionData = {
    useAddonManager: "permanent",
    manifest: {
      page_action: {
        default_title: "test_ext_pageAction_shutdown.js",
        browser_style: false,
      },
    },
  };

  // Simulate starting up the app.
  PageActions.init();
  await promiseStartupManager();

  let extension = ExtensionTestUtils.loadExtension(extensionData);
  await extension.startup();

  let actions = () =>
    PageActions.actions.filter(action => action.extensionID === extension.id);
  Assert.equal(actions().length, 1, "The extension registered a page action");

  await promiseShutdownManager();
  PageActions._reset();
  PageActions.init(false);
  await promiseStartupManager();
  await extension.awaitStartup();

  Assert.equal(actions().length, 1, "Restarting restores a single page action");
  await extension.unload();
  Assert.equal(actions().length, 0, "Unloading removes the page action");
  await promiseShutdownManager();
});
