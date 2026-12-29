const PERMISSIONS_URL =
  "chrome://browser/content/preferences/dialogs/sitePermissions.xhtml";
let sitePermissionsDialog;

function waitForMessageChange(
  element,
  cb,
  opts = { attributes: true, attributeFilter: ["hidden"] }
) {
  return waitForMutation(element, opts, cb);
}

function getElement(id, doc = gBrowser.contentDocument) {
  return doc.getElementById(id);
}

function waitForMessageHidden(messageId, doc) {
  return waitForMessageChange(
    getElement(messageId, doc),
    target => target.hidden
  );
}

function waitForMessageShown(messageId, doc) {
  return waitForMessageChange(
    getElement(messageId, doc),
    target => !target.hidden
  );
}

function waitForEnableMessage(messageId, doc) {
  return waitForMessageChange(
    getElement(messageId, doc),
    target => target.classList.contains("extension-controlled-disabled"),
    { attributeFilter: ["class"], attributes: true }
  );
}

async function openNotificationsPermissionDialog() {
  let dialogOpened = promiseLoadSubDialog(PERMISSIONS_URL);

  await SpecialPowers.spawn(gBrowser.selectedBrowser, [], function () {
    let doc = content.document;
    let settingsButton = doc.getElementById("notificationSettingsButton");
    settingsButton.click();
  });

  sitePermissionsDialog = await dialogOpened;
  await sitePermissionsDialog.document.mozSubdialogReady;
}

async function disableExtensionViaClick(labelId, disableButtonId, doc, addon) {
  let controlledLabel = doc.getElementById(labelId);

  let enableMessageShown = waitForEnableMessage(labelId, doc);
  doc.getElementById(disableButtonId).click();
  await enableMessageShown;
  Assert.ok(addon.userDisabled, "The controlling extension was disabled");

  // The user can dismiss the enable instructions.
  let hidden = waitForMessageHidden(labelId, doc);
  controlledLabel.querySelector("image:last-of-type").click();
  await hidden;
}

add_task(async function testExtensionControlledWebNotificationsPermission() {
  let manifest = {
    manifest_version: 2,
    name: "TestExtension",
    version: "1.0",
    description: "Testing WebNotificationsDisable",
    browser_specific_settings: { gecko: { id: "@web_notifications_disable" } },
    permissions: ["browserSettings"],
    browser_action: {
      default_title: "Testing",
    },
  };

  await openPreferencesViaOpenPreferencesAPI("permissionsData", {
    leaveOpen: true,
  });
  await openNotificationsPermissionDialog();

  let doc = sitePermissionsDialog.document;
  let extensionControlledContent = doc.getElementById(
    "browserNotificationsPermissionExtensionContent"
  );

  // Test that extension content is initially hidden.
  ok(
    extensionControlledContent.hidden,
    "Extension content is initially hidden"
  );

  // Install an extension that will disable web notifications permission.
  let messageShown = waitForMessageShown(
    "browserNotificationsPermissionExtensionContent",
    doc
  );
  let extension = ExtensionTestUtils.loadExtension({
    manifest,
    useAddonManager: "permanent",
    background() {
      browser.browserSettings.webNotificationsDisabled.set({ value: true });
      browser.test.sendMessage("load-extension");
    },
  });
  await extension.startup();
  await extension.awaitMessage("load-extension");
  await messageShown;

  is(
    extensionControlledContent.hidden,
    false,
    "The extension controlled row is not hidden"
  );

  await disableExtensionViaClick(
    extensionControlledContent.id,
    "disableNotificationsPermissionExtension",
    doc,
    await AddonManager.getAddonByID(extension.id)
  );

  // Verify that the extension controlled content is hidden again.
  is(
    extensionControlledContent.hidden,
    true,
    "The extension controlled row is now hidden"
  );

  // Close the site permissions dialog and wait for it to finish closing
  let dialogClosed = BrowserTestUtils.waitForEvent(
    gBrowser.contentWindow.gSubDialog._dialogStack,
    "dialogclose"
  );
  sitePermissionsDialog.document
    .querySelector("dialog")
    .getButton("cancel")
    .click();
  await dialogClosed;
  sitePermissionsDialog = null;

  // Wait a tick to allow cleanup to complete
  await new Promise(resolve => Services.tm.dispatchToMainThread(resolve));

  await extension.unload();
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

add_task(async function testExtensionControlledTrackingProtection() {
  const TP_PREF = "privacy.trackingprotection.enabled";
  const PBM_PREF = "privacy.trackingprotection.pbmode.enabled";
  const EXTENSION_ID = "tracking-protection@tests";
  await SpecialPowers.pushPrefEnv({
    set: [
      [TP_PREF, false],
      [PBM_PREF, true],
      ["browser.contentblocking.category", "custom"],
    ],
  });

  await openPreferencesViaOpenPreferencesAPI("etp", { leaveOpen: true });
  const doc = gBrowser.contentDocument;
  const win = gBrowser.contentWindow;
  const tab = gBrowser.selectedTab;

  async function waitForState(provider, controlled) {
    await TestUtils.waitForCondition(() => {
      const row = doc.getElementById(`setting-control-${provider}`);
      const button = row?.querySelector("moz-button");
      const standard = doc.getElementById("etpLevelStandard");
      const strict = doc.getElementById("etpLevelStrict");
      return (
        row &&
        standard &&
        strict &&
        !!standard.disabled === controlled &&
        !!strict.disabled === controlled &&
        (controlled
          ? BrowserTestUtils.isVisible(row) &&
            row.setting.controllingExtensionInfo?.id === EXTENSION_ID &&
            button?.disabled === false
          : row.hidden)
      );
    }, "Tracking protection controls reflect extension ownership");
    is(
      Services.prefs.getBoolPref(TP_PREF),
      controlled,
      "The extension's tracking protection preference is preserved"
    );
    ok(
      Services.prefs.getBoolPref(PBM_PREF),
      "Private-window protection remains enabled"
    );
  }

  await waitForState("trackingProtectionProvider", false);
  const extension = ExtensionTestUtils.loadExtension({
    useAddonManager: "permanent",
    manifest: {
      name: "Tracking provider",
      browser_specific_settings: { gecko: { id: EXTENSION_ID } },
      permissions: ["privacy"],
    },
    async background() {
      await browser.privacy.websites.trackingProtectionMode.set({
        value: "always",
      });
      browser.test.sendMessage("tracking-control-registered");
    },
  });
  let unloaded = false;
  registerCleanupFunction(async () => {
    if (!unloaded) {
      await extension.unload();
    }
  });
  try {
    await extension.startup();
    await extension.awaitMessage("tracking-control-registered");
    await waitForState("trackingProtectionProvider", true);
    ok(
      doc.getElementById("etpResetStandardButton").disabled,
      "Standard reset cannot overwrite the extension"
    );
    ok(
      doc.getElementById("etpResetStrictButton").disabled,
      "Strict reset cannot overwrite the extension"
    );

    await win.gotoPref("etpCustomize");
    await waitForState("trackingProtectionProviderCustom", true);
    const toggle = doc.getElementById("etpCustomTrackingProtectionEnabled");
    const context = doc.getElementById(
      "etpCustomTrackingProtectionEnabledContext"
    );
    ok(
      toggle.disabled,
      "The custom protection toggle respects extension ownership"
    );
    ok(
      context.disabled,
      "The window-context selector respects extension ownership"
    );

    doc
      .getElementById("setting-control-trackingProtectionProviderCustom")
      .querySelector("moz-button")
      .click();
    await waitForState("trackingProtectionProviderCustom", false);
    await TestUtils.waitForCondition(
      () => !toggle.disabled && !context.disabled,
      "Custom controls become editable after disabling the provider"
    );
    ok(
      !doc.getElementById("etpResetStandardButton").disabled,
      "Standard reset becomes available again"
    );
    ok(
      !doc.getElementById("etpResetStrictButton").disabled,
      "Strict reset becomes available again"
    );

    const addon = await AddonManager.getAddonByID(EXTENSION_ID);
    await addon.enable();
    await extension.awaitMessage("tracking-control-registered");
    await waitForState("trackingProtectionProviderCustom", true);
    await extension.unload();
    unloaded = true;
    await waitForState("trackingProtectionProviderCustom", false);
    await TestUtils.waitForCondition(
      () => !toggle.disabled && !context.disabled,
      "Uninstalling the provider releases custom controls"
    );
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function testExtensionControlledPasswordManager() {
  await openPreferencesViaOpenPreferencesAPI("privacy", { leaveOpen: true });
  let document = gBrowser.contentDocument;
  const controlId = "setting-control-passwordManagerProvider";
  const groupSelector = 'setting-group[groupid="passwordManagerExtension"]';

  await TestUtils.waitForCondition(
    () =>
      document.getElementById(controlId) &&
      BrowserTestUtils.isHidden(document.querySelector(groupSelector)),
    "No manager leaves the complete password section hidden"
  );

  function loadManager(id, name) {
    const extension = ExtensionTestUtils.loadExtension({
      manifest: {
        name,
        permissions: ["privacy"],
        browser_specific_settings: { gecko: { id } },
      },
      useAddonManager: "permanent",
      async background() {
        await browser.privacy.services.passwordSavingEnabled.set({
          value: false,
        });
        browser.test.sendMessage("control-registered");
      },
    });
    registerCleanupFunction(() => extension.unload());
    return extension;
  }

  async function waitForManager(id) {
    await TestUtils.waitForCondition(() => {
      const control = document.getElementById(controlId);
      const button = control?.querySelector("moz-button");
      return (
        control &&
        BrowserTestUtils.isVisible(control) &&
        control.setting.controllingExtensionInfo?.id === id &&
        button?.disabled === false
      );
    }, "The active extension controls the password setting");
  }

  const first = loadManager("password-first@tests", "First manager");
  await first.startup();
  await first.awaitMessage("control-registered");
  await waitForManager(first.id);
  Assert.ok(
    !document
      .getElementById(controlId)
      .querySelector("moz-checkbox, moz-toggle, input"),
    "The provider status does not expose a built-in password-saving control"
  );

  const providerControl = document.getElementById(controlId);
  providerControl.focus();
  Assert.equal(
    document.activeElement,
    providerControl.querySelector("moz-button"),
    "The provider row delegates keyboard focus to its management action"
  );

  const second = loadManager("password-second@tests", "Second manager");
  await second.startup();
  await second.awaitMessage("control-registered");
  await waitForManager(second.id);

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
  await openPreferencesViaOpenPreferencesAPI("privacy", { leaveOpen: true });
  document = gBrowser.contentDocument;
  await waitForManager(second.id);

  document.getElementById(controlId).querySelector("moz-button").click();
  await waitForManager(first.id);

  document.getElementById(controlId).querySelector("moz-button").click();
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isHidden(document.querySelector(groupSelector)),
    "No active manager leaves the complete password section hidden"
  );
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});
