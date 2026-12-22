const PROXY_PREF = "network.proxy.type";

XPCOMUtils.defineLazyPreferenceGetter(this, "proxyType", PROXY_PREF);

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);
AddonTestUtils.initMochitest(this);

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

async function disableExtensionViaClick(labelId, disableButtonId, doc) {
  let controlledLabel = doc.getElementById(labelId);

  let enableMessageShown = waitForEnableMessage(labelId, doc);
  doc.getElementById(disableButtonId).click();
  await enableMessageShown;

  let controlledDescription = controlledLabel.querySelector("description");
  is(
    doc.l10n.getAttributes(controlledDescription.querySelector("label")).id,
    "extension-controlled-enable",
    "The user is notified of how to enable the extension again."
  );

  // The user can dismiss the enable instructions.
  let hidden = waitForMessageHidden(labelId, doc);
  controlledLabel.querySelector("image:last-of-type").click();
  await hidden;
}

async function reEnableExtension(addon, labelId) {
  let controlledMessageShown = waitForMessageShown(labelId);
  await addon.enable();
  await controlledMessageShown;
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

  let controlledDesc = extensionControlledContent.querySelector("description");
  Assert.deepEqual(
    doc.l10n.getAttributes(controlledDesc),
    {
      id: "extension-controlling-web-notifications",
      args: {
        name: "TestExtension",
      },
    },
    "The user is notified that an extension is controlling the web notifications permission"
  );
  is(
    extensionControlledContent.hidden,
    false,
    "The extension controlled row is not hidden"
  );

  // Disable the extension.
  doc.getElementById("disableNotificationsPermissionExtension").click();

  // Verify the user is notified how to enable the extension.
  await waitForEnableMessage(extensionControlledContent.id, doc);
  is(
    doc.l10n.getAttributes(controlledDesc.querySelector("label")).id,
    "extension-controlled-enable",
    "The user is notified of how to enable the extension again"
  );

  // Verify the enable message can be dismissed.
  let hidden = waitForMessageHidden(extensionControlledContent.id, doc);
  let dismissButton = controlledDesc.querySelector("image:last-of-type");
  dismissButton.click();
  await hidden;

  // Verify that the extension controlled content in hidden again.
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
      const message = row?.querySelector(".extension-controlled-message-bar");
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
            message?.messageL10nArgs?.name === "Tracking provider"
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

  async function waitForManager(name) {
    await TestUtils.waitForCondition(() => {
      const control = document.getElementById(controlId);
      const message = control?.querySelector(
        ".extension-controlled-message-bar"
      );
      return (
        control &&
        BrowserTestUtils.isVisible(control) &&
        message?.messageL10nArgs?.name === name
      );
    }, "The active extension controls the password setting");
  }

  const first = loadManager("password-first@tests", "First manager");
  await first.startup();
  await first.awaitMessage("control-registered");
  await waitForManager("First manager");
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
  await waitForManager("Second manager");

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
  await openPreferencesViaOpenPreferencesAPI("privacy", { leaveOpen: true });
  document = gBrowser.contentDocument;
  await waitForManager("Second manager");

  document.getElementById(controlId).querySelector("moz-button").click();
  await waitForManager("First manager");

  document.getElementById(controlId).querySelector("moz-button").click();
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isHidden(document.querySelector(groupSelector)),
    "No active manager leaves the complete password section hidden"
  );
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});

add_task(async function testExtensionControlledProxyConfig() {
  const proxySvc = Ci.nsIProtocolProxyService;
  const PROXY_DEFAULT = proxySvc.PROXYCONFIG_SYSTEM;
  const EXTENSION_ID = "@set_proxy";
  const CONTROLLED_SECTION_ID = "proxyExtensionContent";
  const CONTROLLED_BUTTON_ID = "disableProxyExtension";
  const CONNECTION_SETTINGS_SETTING_ID = "connectionSettings";
  const PANEL_URL =
    "chrome://browser/content/preferences/dialogs/connection.xhtml";

  await SpecialPowers.pushPrefEnv({ set: [[PROXY_PREF, PROXY_DEFAULT]] });

  function background() {
    browser.proxy.settings.set({
      value: { proxyType: "none", autoLogin: true },
    });
  }

  function assertConnectionSettingsMessage(doc, isControlled) {
    let settingControl = getSettingControl(
      CONNECTION_SETTINGS_SETTING_ID,
      doc.documentGlobal
    );
    Assert.ok(
      settingControl,
      `Got setting for ${CONNECTION_SETTINGS_SETTING_ID}`
    );
    let messageBar = settingControl.controlledMessageBarRef.value;
    if (isControlled) {
      Assert.ok(messageBar, "Controlled message exists");
      Assert.ok(
        BrowserTestUtils.isVisible(messageBar),
        "Controlled message exists"
      );
    } else {
      Assert.ok(!messageBar, "Controlled message does not exist");
    }
  }

  async function connectionSettingsMessagePromise(doc, isControlled) {
    let settingControl = getSettingControl(
      CONNECTION_SETTINGS_SETTING_ID,
      doc.documentGlobal
    );
    Assert.ok(
      settingControl,
      `Got setting for ${CONNECTION_SETTINGS_SETTING_ID}`
    );
    let messageBar = settingControl.controlledMessageBarRef.value;
    if (isControlled != messageBar) {
      await waitForSettingChange(settingControl.setting);
    }
    assertConnectionSettingsMessage(doc, isControlled);
  }

  function verifyProxyState(doc, isControlled) {
    let isPanel = doc.getElementById(CONTROLLED_BUTTON_ID);
    is(
      proxyType === proxySvc.PROXYCONFIG_DIRECT,
      isControlled,
      "Proxy pref is set to the expected value."
    );

    if (isPanel) {
      let controlledSection = doc.getElementById(CONTROLLED_SECTION_ID);

      is(
        controlledSection.hidden,
        !isControlled,
        "The extension controlled row's visibility is as expected."
      );
      if (isPanel) {
        is(
          doc.getElementById(CONTROLLED_BUTTON_ID).hidden,
          !isControlled,
          "The disable extension button's visibility is as expected."
        );
      }
      if (isControlled) {
        let controlledDesc = controlledSection.querySelector("description");
        Assert.deepEqual(
          doc.l10n.getAttributes(controlledDesc),
          {
            id: "extension-controlling-proxy-config",
            args: {
              name: "set_proxy",
            },
          },
          "The user is notified that an extension is controlling proxy settings."
        );
      }
      function getProxyControls() {
        let controlGroup = doc.getElementById("networkProxyType");
        let manualControlContainer = controlGroup.querySelector("#proxy-grid");
        return {
          manualControls: [
            ...manualControlContainer.querySelectorAll(
              "label[data-l10n-id]:not([control=networkProxyNone])"
            ),
            ...manualControlContainer.querySelectorAll("input"),
            ...manualControlContainer.querySelectorAll("checkbox"),
            ...doc.querySelectorAll("#networkProxySOCKSVersion > radio"),
          ],
          pacControls: [doc.getElementById("networkProxyAutoconfigURL")],
          otherControls: [
            doc.querySelector("label[control=networkProxyNone]"),
            doc.getElementById("networkProxyNone"),
            ...controlGroup.querySelectorAll(":scope > radio"),
            ...doc.querySelectorAll("#ConnectionsDialogPane > checkbox"),
          ],
        };
      }
      let controlState = isControlled ? "disabled" : "enabled";
      let controls = getProxyControls();
      for (let element of controls.manualControls) {
        let disabled =
          isControlled || proxyType !== proxySvc.PROXYCONFIG_MANUAL;
        is(
          element.disabled,
          disabled,
          `Manual proxy controls should be ${controlState} - control: ${element.outerHTML}.`
        );
      }
      for (let element of controls.pacControls) {
        let disabled = isControlled || proxyType !== proxySvc.PROXYCONFIG_PAC;
        is(
          element.disabled,
          disabled,
          `PAC proxy controls should be ${controlState} - control: ${element.outerHTML}.`
        );
      }
      for (let element of controls.otherControls) {
        is(
          element.disabled,
          isControlled,
          `Other proxy controls should be ${controlState} - control: ${element.outerHTML}.`
        );
      }
    } else {
      assertConnectionSettingsMessage(doc, isControlled);
    }
  }

  async function reEnableProxyExtension(addon) {
    let messageChanged = connectionSettingsMessagePromise(mainDoc, true);
    await addon.enable();
    await messageChanged;
  }

  async function openProxyPanel() {
    let panel = await openAndLoadSubDialog(PANEL_URL);
    let closingPromise = BrowserTestUtils.waitForEvent(
      panel.document.getElementById("ConnectionsDialog"),
      "dialogclosing"
    );
    ok(panel, "Proxy panel opened.");
    return { panel, closingPromise };
  }

  async function closeProxyPanel(panelObj) {
    let dialog = panelObj.panel.document.getElementById("ConnectionsDialog");
    dialog.cancelDialog();
    let panelClosingEvent = await panelObj.closingPromise;
    ok(panelClosingEvent, "Proxy panel closed.");
  }

  await openPreferencesViaOpenPreferencesAPI("connectionSecurity", {
    leaveOpen: true,
  });
  let mainDoc = gBrowser.contentDocument;

  is(
    gBrowser.currentURI.spec,
    "about:preferences#connectionSecurity",
    "The connection security pane is selected"
  );

  verifyProxyState(mainDoc, false);

  // Open the connections panel.
  let panelObj = await openProxyPanel();
  let panelDoc = panelObj.panel.document;

  verifyProxyState(panelDoc, false);

  await closeProxyPanel(panelObj);

  verifyProxyState(mainDoc, false);

  // Install an extension that controls proxy settings. The extension needs
  // incognitoOverride because controlling the proxy.settings requires private
  // browsing access.
  let extension = ExtensionTestUtils.loadExtension({
    incognitoOverride: "spanning",
    useAddonManager: "permanent",
    manifest: {
      name: "set_proxy",
      browser_specific_settings: { gecko: { id: EXTENSION_ID } },
      permissions: ["proxy"],
    },
    background,
  });

  let messageChanged = connectionSettingsMessagePromise(mainDoc, true);
  await extension.startup();
  await messageChanged;
  let addon = await AddonManager.getAddonByID(EXTENSION_ID);

  verifyProxyState(mainDoc, true);

  const lockedPanel = await openProxyPanel();
  const lockedPanelDoc = lockedPanel.panel.document;
  verifyProxyState(lockedPanelDoc, true);
  Assert.ok(
    Services.prefs.getBoolPref("network.proxy.autologin"),
    "The extension enabled proxy auto-login before locking"
  );
  Services.prefs.lockPref("network.proxy.autologin");
  try {
    await TestUtils.waitForCondition(
      () => lockedPanelDoc.getElementById(CONTROLLED_SECTION_ID).hidden,
      "A locked proxy setting prevents the extension control claim"
    );
    Services.prefs.unlockPref("network.proxy.autologin");
    await TestUtils.waitForCondition(
      () => !lockedPanelDoc.getElementById(CONTROLLED_SECTION_ID).hidden,
      "Unlocking restores the active extension control claim"
    );
  } finally {
    if (Services.prefs.prefIsLocked("network.proxy.autologin")) {
      Services.prefs.unlockPref("network.proxy.autologin");
    }
    await closeProxyPanel(lockedPanel);
  }

  await TestUtils.waitForCondition(() => {
    const settingControl = getSettingControl(
      CONNECTION_SETTINGS_SETTING_ID,
      mainDoc.documentGlobal
    );
    const messageBar = settingControl.controlledMessageBarRef.value;
    return messageBar && BrowserTestUtils.isVisible(messageBar);
  }, "Unlocking restores the active extension control claim");

  messageChanged = connectionSettingsMessagePromise(mainDoc, false);

  panelObj = await openProxyPanel();
  panelDoc = panelObj.panel.document;

  verifyProxyState(panelDoc, true);

  await disableExtensionViaClick(
    CONTROLLED_SECTION_ID,
    CONTROLLED_BUTTON_ID,
    panelDoc
  );

  verifyProxyState(panelDoc, false);

  await closeProxyPanel(panelObj);
  await messageChanged;

  verifyProxyState(mainDoc, false);

  await reEnableProxyExtension(addon);

  verifyProxyState(mainDoc, true);
  messageChanged = connectionSettingsMessagePromise(mainDoc, false);

  panelObj = await openProxyPanel();
  panelDoc = panelObj.panel.document;

  verifyProxyState(panelDoc, true);

  await disableExtensionViaClick(
    CONTROLLED_SECTION_ID,
    CONTROLLED_BUTTON_ID,
    panelDoc
  );

  verifyProxyState(panelDoc, false);

  await closeProxyPanel(panelObj);
  await messageChanged;

  verifyProxyState(mainDoc, false);

  // Enable the extension so we get the UNINSTALL event, which is needed by
  // ExtensionPreferencesManager to clean up properly.
  // TODO: BUG 1408226
  await reEnableProxyExtension(addon);

  await extension.unload();

  BrowserTestUtils.removeTab(gBrowser.selectedTab);
});
