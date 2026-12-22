"use strict";

ChromeUtils.defineESModuleGetters(this, {
  ExtensionParent: "resource://gre/modules/ExtensionParent.sys.mjs",
  MockRegistrar: "resource://testing-common/MockRegistrar.sys.mjs",
  TestUtils: "resource://testing-common/TestUtils.sys.mjs",
  sinon: "resource://testing-common/Sinon.sys.mjs",
});

const shownAlerts = [];

add_setup(function setup_alerts() {
  const cid = MockRegistrar.register("@mozilla.org/alerts-service;1", {
    showAlert(alert, listener) {
      shownAlerts.push({ alert, listener });
    },
    closeAlert() {},
    QueryInterface: ChromeUtils.generateQI(["nsIAlertsService"]),
  });
  registerCleanupFunction(() => MockRegistrar.unregister(cid));
});

async function startNotifications() {
  shownAlerts.length = 0;
  const extension = ExtensionTestUtils.loadExtension({
    manifest: { permissions: ["notifications"] },
    files: { "pending.png": "" },
    background() {
      browser.test.onMessage.addListener(async (command, options) => {
        if (command === "create") {
          await browser.notifications.create("shared", options);
          browser.test.sendMessage("created");
        } else if (command === "clear") {
          browser.test.sendMessage(
            "cleared",
            await browser.notifications.clear("shared")
          );
        } else if (command === "snapshot") {
          browser.test.sendMessage(
            "snapshot",
            await browser.notifications.getAll()
          );
        }
      });
      browser.test.sendMessage("ready");
    },
  });
  await extension.startup();
  await extension.awaitMessage("ready");
  await ExtensionParent.apiManager.asyncLoadModule("notifications");
  return extension;
}

async function createNotification(extension, title, iconUrl) {
  extension.sendMessage("create", {
    type: "basic",
    title,
    message: title,
    ...(iconUrl ? { iconUrl } : {}),
  });
  await extension.awaitMessage("created");
}

async function snapshot(extension) {
  extension.sendMessage("snapshot");
  return extension.awaitMessage("snapshot");
}

async function withPendingImage(task) {
  const extension = await startNotifications();
  const decoded = Promise.withResolvers();
  let requested = false;
  const chromeUtils = ExtensionParent.apiManager.global.ChromeUtils;
  const original = chromeUtils.fetchDecodedImage;
  const stub = sinon
    .stub(chromeUtils, "fetchDecodedImage")
    .callsFake((uri, ...args) => {
      if (uri.spec.endsWith("/pending.png")) {
        requested = true;
        return decoded.promise;
      }
      return original.call(chromeUtils, uri, ...args);
    });
  try {
    await createNotification(extension, "pending", "pending.png");
    Assert.ok(
      requested,
      "The notification requested its icon before acknowledging creation"
    );
    Assert.equal(shownAlerts.length, 0, "The image is still loading");
    await task(extension, decoded);
  } finally {
    decoded.resolve();
    await TestUtils.waitForTick();
    stub.restore();
    await extension.unload();
  }
}

add_task(async function test_replaced_pending_image_cannot_show() {
  await withPendingImage(async (extension, decoded) => {
    await createNotification(extension, "replacement");
    Assert.equal(shownAlerts.length, 1);
    Assert.equal(shownAlerts[0].alert.title, "replacement");

    decoded.resolve();
    await TestUtils.waitForTick();
    Assert.equal(
      shownAlerts.length,
      1,
      "The obsolete image cannot reshow its notification"
    );
    Assert.equal((await snapshot(extension)).shared.title, "replacement");
  });
});

add_task(async function test_cleared_pending_image_cannot_show() {
  await withPendingImage(async (extension, decoded) => {
    extension.sendMessage("clear");
    Assert.equal(await extension.awaitMessage("cleared"), true);
    decoded.resolve();
    await TestUtils.waitForTick();
    Assert.equal(shownAlerts.length, 0, "Cleared notifications stay closed");
    Assert.deepEqual(await snapshot(extension), {});
    extension.sendMessage("clear");
    Assert.equal(await extension.awaitMessage("cleared"), false);
  });
});

add_task(async function test_old_finished_callback_preserves_replacement() {
  const extension = await startNotifications();
  try {
    await createNotification(extension, "initial");
    const initial = shownAlerts[0];
    await createNotification(extension, "replacement");
    Assert.equal(shownAlerts.length, 2);

    initial.listener.observe(null, "alertfinished", null);
    Assert.equal((await snapshot(extension)).shared.title, "replacement");

    shownAlerts[1].listener.observe(null, "alertfinished", null);
    Assert.deepEqual(await snapshot(extension), {});
  } finally {
    await extension.unload();
  }
});
