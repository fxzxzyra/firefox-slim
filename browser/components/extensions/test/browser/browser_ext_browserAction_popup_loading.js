"use strict";

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

async function installTestAddon(addonId, unpacked = false) {
  let xpi = AddonTestUtils.createTempWebExtensionFile({
    manifest: {
      browser_specific_settings: { gecko: { id: addonId } },
      browser_action: {
        default_popup: "popup.html",
        default_area: "navbar",
      },
    },
    files: {
      "popup.html": `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
            <link rel="stylesheet" href="popup.css">
            </head>
            <body>
            </body>
          </html>
      `,
      "popup.css": `@import "imported.css";`,
      "imported.css": `
        /* ${"x\n".repeat(600000)} */
        body { width: 300px; height: 300px; background: red; }
      `,
    },
  });

  if (unpacked) {
    // This temporary directory is going to be removed from the
    // cleanup function, but also make it unique as we do for the
    // other temporary files (e.g. like getTemporaryFile as defined
    // in XPIInstall.sys.mjs).
    const random = Math.round(Math.random() * 36 ** 3).toString(36);
    const tmpDirName = `mochitest_unpacked_addons_${random}`;
    let tmpExtPath = FileUtils.getDir("TmpD", [tmpDirName]);
    tmpExtPath.create(Ci.nsIFile.DIRECTORY_TYPE, FileUtils.PERMS_DIRECTORY);
    registerCleanupFunction(() => {
      tmpExtPath.remove(true);
    });

    // Unpacking the xpi file into the tempoary directory.
    const extDir = await AddonTestUtils.manuallyInstall(
      xpi,
      tmpExtPath,
      null,
      /* unpacked */ true
    );

    // Install temporarily as unpacked.
    return AddonManager.installTemporaryAddon(extDir);
  }

  // Install temporarily as packed.
  return AddonManager.installTemporaryAddon(xpi);
}

async function checkPopupLoading(unpacked) {
  const addon = await installTestAddon("popup-loading@test", unpacked);
  const extension = WebExtensionPolicy.getByID(addon.id).extension;
  try {
    for (let i = 0; i < 3; i++) {
      await clickBrowserAction(extension);
      await TestUtils.waitForCondition(
        () => SidebarController.extensionPopup?.browser,
        "The action has created its popup browser"
      );
      const popup = SidebarController.extensionPopup;
      const browser = popup.browser;
      await closeBrowserAction(extension);
      await popup.closed;
      Assert.ok(!browser.isConnected, "Closing removes the loading document");
    }

    const shown = awaitExtensionPanel(extension);
    await clickBrowserAction(extension);
    const browser = await shown;
    const result = await SpecialPowers.spawn(browser, [], () => ({
      ready: content.document.readyState,
      background: content.getComputedStyle(content.document.body)
        .backgroundColor,
    }));
    Assert.deepEqual(
      result,
      { ready: "complete", background: "rgb(255, 0, 0)" },
      "Reopening finishes loading the imported stylesheet"
    );
  } finally {
    await addon.uninstall();
  }
  Assert.ok(
    !SidebarController.extensionPopup,
    "Uninstall removes the open popup"
  );
}

add_task(async function test_popup_loading_unpacked() {
  await checkPopupLoading(true);
});

add_task(async function test_popup_loading_packed() {
  await checkPopupLoading(false);
});
