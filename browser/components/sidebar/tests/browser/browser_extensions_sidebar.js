/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ExtensionCommon } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionCommon.sys.mjs"
);

const { AddonTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/AddonTestUtils.sys.mjs"
);

AddonTestUtils.initMochitest(this);

add_setup(() =>
  SpecialPowers.pushPrefEnv({
    set: [
      ["layout.css.devPixelsPerPx", 1],
      ["sidebar.visibility", "hide-on-close"],
      ["sidebar.extensions.unpinned", ""],
    ],
  })
);

async function sendMessage(extension, msg, data) {
  extension.sendMessage({ msg, data });
  await extension.awaitMessage("done");
}

add_task(async function test_extension_sidebar_actions() {
  const sidebar = document.querySelector("sidebar-main");

  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);
  is(sidebar.extensionButtons.length, 1, "Extension is shown in the sidebar.");

  // Default icon and title matches.
  let button = sidebar.extensionButtons[0];
  let iconUrl = `moz-extension://${extension.uuid}/icon.png`;
  is(button.iconSrc, iconUrl, "Extension has the correct icon.");
  is(button.title, "Default Title", "Extension has the correct title.");

  // Icon can be updated.
  await sendMessage(extension, "set-icon", "updated-icon.png");
  await sidebar.updateComplete;
  iconUrl = `moz-extension://${extension.uuid}/updated-icon.png`;
  is(button.iconSrc, iconUrl, "Extension has updated icon.");

  // Title can be updated.
  await sendMessage(extension, "set-title", "Updated Title");
  await sidebar.updateComplete;
  is(button.title, "Updated Title", "Extension has updated title.");
  await BrowserTestUtils.waitForMutationCondition(
    SidebarController.panelHeader.shadowRoot.querySelector(
      ".sidebar-panel-title"
    ),
    { characterData: true },
    ({ textContent }) => textContent.includes("Updated Title"),
    { msg: "Panel header shows updated title." }
  );

  sidebar.expanded = false;
  await sidebar.updateComplete;
  ok(!button.hasVisibleLabel, "Title is hidden when sidebar is collapsed.");

  // Panel can be updated.
  await sendMessage(extension, "set-panel", "1.html");
  const panelUrl = `moz-extension://${extension.uuid}/1.html`;
  const browser = SidebarController.browser.contentDocument.getElementById(
    "webext-panels-browser"
  );
  await BrowserTestUtils.browserLoaded(browser, false, panelUrl);

  // Panel can be closed.
  const promiseClosed = BrowserTestUtils.waitForEvent(
    SidebarController._box,
    "sidebar-hide"
  );
  const header = SidebarController.panelHeader;
  EventUtils.synthesizeMouseAtCenter(header.closeButton, {}, window);
  await promiseClosed;
  await SidebarController.waitUntilStable();

  await SidebarTestUtils.ensureLauncherVisible(window);

  await extension.unload();
  await sidebar.updateComplete;
  is(
    sidebar.extensionButtons.length,
    0,
    "Extension is removed from the sidebar."
  );
});

add_task(async function test_extension_update_keeps_other_panel_header() {
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  const extensionCommandID = SidebarController.currentID;

  await SidebarTestUtils.showPanel(window, "viewCustomizeSidebar");
  const header = SidebarController.panelHeader;
  const otherPanelTitle = header.heading;

  // Updating the extension's title must not change the header.
  await sendMessage(extension, "set-title", "Updated Title");
  Assert.equal(
    header.heading,
    otherPanelTitle,
    "Header unchanged after setTitle."
  );

  // Installing another sidebar extension must not change the header.
  const extension2 = ExtensionTestUtils.loadExtension({
    ...extData,
    manifest: {
      sidebar_action: {
        ...extData.manifest.sidebar_action,
        default_title: "Second Extension",
        open_at_install: false,
      },
    },
  });
  await extension2.startup();
  Assert.equal(
    header.heading,
    otherPanelTitle,
    "Header unchanged after install."
  );

  // Opening the extension panel shows its (updated) title.
  await SidebarTestUtils.showPanel(window, extensionCommandID);
  await extension.awaitMessage("sidebar");
  Assert.equal(header.heading, "Updated Title", "Extension header is shown.");

  SidebarTestUtils.closePanel(window);
  await extension2.unload();
  await extension.unload();
});

add_task(async function test_open_new_window_after_install() {
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");

  const sidebar = document.querySelector("sidebar-main");
  await SidebarTestUtils.ensureLauncherVisible(window);
  is(
    sidebar.extensionButtons.length,
    1,
    "Extension is shown in new browser window."
  );

  await BrowserTestUtils.withNewTab("about:addons", async browser => {
    await BrowserTestUtils.synthesizeMouseAtCenter(
      "categories-box moz-page-nav-button[view=extension]",
      {},
      browser
    );
    const extensionToggle = await TestUtils.waitForCondition(
      () =>
        browser.contentDocument.querySelector(
          `addon-card[addon-id="${extension.id}"] moz-toggle`
        ),
      "Toggle button for extension is shown."
    );

    let promiseEvent = BrowserTestUtils.waitForEvent(
      window,
      "SidebarItemRemoved"
    );
    extensionToggle.click();
    await promiseEvent;
    await sidebar.updateComplete;
    is(sidebar.extensionButtons.length, 0, "The extension is disabled.");

    promiseEvent = BrowserTestUtils.waitForEvent(window, "SidebarItemAdded");
    extensionToggle.click();
    await promiseEvent;
    await sidebar.updateComplete;
    is(sidebar.extensionButtons.length, 1, "The extension is enabled.");
  });

  await extension.unload();
  await sidebar.updateComplete;
  is(
    sidebar.extensionButtons.length,
    0,
    "Extension is removed from the sidebar."
  );
});

add_task(async function test_open_new_private_window_after_install() {
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);

  const privateWin = await BrowserTestUtils.openNewBrowserWindow({
    private: true,
  });
  let sidebar = privateWin.document.querySelector("sidebar-main");

  info("Waiting for extension buttons to update");
  await BrowserTestUtils.waitForMutationCondition(
    sidebar,
    { childList: true, subTree: true },
    () => !!sidebar.extensionButtons
  );
  is(
    sidebar.extensionButtons.length,
    0,
    "Extension is hidden in private browser window."
  );

  ok(
    SidebarController.getExtensions().some(
      panel => panel.extensionId === extension.id
    ),
    "The extension panel remains registered"
  );

  // Test removing an extension
  await extension.unload();

  ok(
    !SidebarController.getExtensions().some(
      panel => panel.extensionId === extension.id
    ),
    "The uninstalled extension has no registered panel"
  );

  const newWin = await BrowserTestUtils.openNewBrowserWindow();
  sidebar = newWin.document.querySelector("sidebar-main");
  ok(sidebar, "Sidebar is shown in new window.");

  info("Waiting for extension buttons to be present");
  await BrowserTestUtils.waitForMutationCondition(
    sidebar,
    { childList: true, subTree: true },
    () => !!sidebar.extensionButtons
  );
  is(
    sidebar.extensionButtons.length,
    0,
    "Removed extension is not visible in new browser window."
  );

  is(
    Services.prefs
      .getStringPref("sidebar.extensions.unpinned")
      .split(",")
      .sort()
      .join(),
    "",
    "Extension has no pinned launcher entry"
  );

  await BrowserTestUtils.closeWindow(newWin);
  await BrowserTestUtils.closeWindow(privateWin);
});

add_task(async function test_customize_sidebar_extensions() {
  const sidebar = document.querySelector("sidebar-main");
  await sidebar.updateComplete;

  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);
  let extensionButtonCount = sidebar.extensionButtons.length;
  is(extensionButtonCount, 1, "Extension is shown in the sidebar.");

  await SidebarTestUtils.showPanel(window, "viewCustomizeSidebar");
  let customizeDocument = SidebarController.browser.contentDocument;
  const customizeComponent =
    customizeDocument.querySelector("sidebar-customize");

  let checkedInputs = Array.from(customizeComponent.extensionInputs).filter(
    input => input.checked
  );

  is(
    extensionButtonCount,
    checkedInputs.length,
    "The button for the extension entrypoint is in the launcher and input checked."
  );

  ok(
    SidebarController.getExtensions().some(
      panel => panel.extensionId === extension.id
    ),
    "The extension panel remains registered"
  );

  // Default icon and title matches.
  const extensionLabel = checkedInputs[0].getAttribute("label");
  let iconUrl = `moz-extension://${extension.uuid}/icon.png`;
  let iconEl = checkedInputs[0].getAttribute("iconsrc");
  is(iconEl, iconUrl, "Extension has the correct icon.");
  is(extensionLabel, "Default Title", "Extension has the correct title.");

  customizeComponent.extensionInputs[0].click();
  await sidebar.updateComplete;
  is(
    sidebar.extensionButtons.length,
    0,
    "Extension is removed from the sidebar launcher."
  );

  is(
    Services.prefs
      .getStringPref("sidebar.extensions.unpinned")
      .split(",")
      .sort()
      .join(),
    extension.id,
    "Extension has no pinned launcher entry"
  );
  // Test reloading an extension
  let readyPromise = AddonTestUtils.promiseWebExtensionStartup(extension.id);
  await sendMessage(extension, "reload-extension", "");
  info("waiting for extension startup");
  await readyPromise;

  await sidebar.updateComplete;
  is(
    sidebar.extensionButtons.length,
    0,
    "Extension is still removed from the sidebar."
  );

  ok(
    SidebarController.getExtensions().some(
      panel => panel.extensionId === extension.id
    ),
    "The extension panel remains registered"
  );

  is(
    Services.prefs
      .getStringPref("sidebar.extensions.unpinned")
      .split(",")
      .sort()
      .join(),
    extension.id,
    "Extension remains unpinned"
  );

  await extension.unload();
});

add_task(async function test_extensions_keyboard_navigation() {
  const sidebar = document.querySelector("sidebar-main");

  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);
  is(sidebar.extensionButtons.length, 1, "Extension is shown in the sidebar.");
  const extension2 = ExtensionTestUtils.loadExtension({ ...extData });
  await extension2.startup();
  await extension2.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);
  is(
    sidebar.extensionButtons.length,
    2,
    "Two extensions are shown in the sidebar."
  );

  await SidebarTestUtils.showPanel(window, "viewCustomizeSidebar");
  let customizeDocument = SidebarController.browser.contentDocument;
  const customizeComponent =
    customizeDocument.querySelector("sidebar-customize");
  let extensionEntrypointsCount = sidebar.extensionButtons.length;
  is(
    customizeComponent.extensionInputs.length,
    extensionEntrypointsCount,
    `${extensionEntrypointsCount} inputs for extensions are shown in the Customize Menu.`
  );

  customizeComponent.extensionLink.focus();
  Assert.equal(
    customizeComponent.shadowRoot.activeElement,
    customizeComponent.extensionLink,
    "Manage extensions link is focused"
  );

  EventUtils.synthesizeKey("KEY_Tab", { shiftKey: true });
  ok(
    isActiveElement(customizeComponent.extensionInputs[1]),
    "Second extension input is now focused."
  );

  info("Press Tab key.");
  EventUtils.synthesizeKey("KEY_Tab", {});
  Assert.equal(
    customizeComponent.shadowRoot.activeElement,
    customizeComponent.extensionLink,
    "Manage extensions link is focused"
  );
  info("Press Enter key.");
  let browserLocationChanged = BrowserTestUtils.waitForLocationChange(
    window.gBrowser,
    "about:addons"
  );
  EventUtils.synthesizeKey("KEY_Enter", {});
  await browserLocationChanged;
  info("about:addons is the new opened tab");

  await extension.unload();
  await extension2.unload();
  await sidebar.updateComplete;
  is(
    sidebar.extensionButtons.length,
    0,
    "Extensions are removed from the sidebar."
  );
});

add_task(async function test_extension_sidebar_hidpi_icon() {
  await SpecialPowers.pushPrefEnv({
    set: [["layout.css.devPixelsPerPx", 2]],
  });

  const sidebar = document.querySelector("sidebar-main");

  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");
  await SidebarTestUtils.ensureLauncherVisible(window);

  const { iconSrc } = sidebar.extensionButtons[0];
  is(
    iconSrc,
    `moz-extension://${extension.uuid}/icon@2x.png`,
    "Extension has the correct icon for HiDPI displays."
  );

  await SpecialPowers.popPrefEnv();
  await extension.unload();
});

add_task(async function test_extension_panel_load() {
  const launcher = document.querySelector("sidebar-main");
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  let textContent;

  async function waitForPanelReady() {
    return Promise.all([
      extension.awaitMessage("sidebar"),
      BrowserTestUtils.waitForEvent(window, "SidebarFocused"),
    ]);
  }

  async function getSidebarPanelContents(win = window) {
    let sidebarBrowser = win.SidebarController.browser;
    is(
      sidebarBrowser.currentURI.spec,
      "chrome://browser/content/webext-panels.xhtml",
      "Sidebar wrapper loaded in sidebar browser"
    );
    let extSidebarBrowser = sidebarBrowser.contentDocument.getElementById(
      "webext-panels-browser"
    );
    ok(extSidebarBrowser, "got extSidebarBrowser");

    const contentResult = await SpecialPowers.spawn(
      extSidebarBrowser,
      [],
      async () => {
        const doc = content.document;
        if (doc.readyState != "complete") {
          await new Promise(resolve =>
            doc.addEventListener("DOMContentLoaded", resolve, { once: true })
          );
        }
        return doc.documentElement.textContent.trim();
      }
    );
    return contentResult;
  }

  const extensionPanelInitialReady = waitForPanelReady();
  await extension.startup();
  const commandID = `${ExtensionCommon.makeWidgetId(extension.id)}-sidebar-action`;

  await extensionPanelInitialReady;
  await SidebarTestUtils.ensureLauncherVisible(window);
  is(launcher.extensionButtons.length, 1, "Extension is shown in the sidebar.");

  ok(SidebarController.isOpen, "The sidebar panel opened on install");
  is(
    SidebarController.currentID,
    commandID,
    "The currentID is the extension's sidebarAction"
  );

  textContent = await getSidebarPanelContents();
  is(
    textContent,
    "A Test Sidebar",
    "Extension's sidebarAction loaded its document into the sidebar panel"
  );

  // check we can toggle it closed and open again
  let panelHiddenPromise = BrowserTestUtils.waitForMutationCondition(
    SidebarController._box,
    { attributes: true, attributeFilter: ["hidden"] },
    () =>
      SidebarController._box.hidden &&
      SidebarController.browser.getAttribute("src") == "about:blank"
  );
  document.getElementById("sidebar-button").click();
  await panelHiddenPromise;
  info("sidebar is closed again");
  const extensionPanelReopenReady = waitForPanelReady();
  document.getElementById("sidebar-button").click();

  info("Waiting for the panel to be shown & focused");
  await extensionPanelReopenReady;

  textContent = await getSidebarPanelContents();
  is(
    textContent,
    "A Test Sidebar",
    "Extension's sidebarAction re-loaded its document into the sidebar panel"
  );

  SidebarController.hide();
  await extension.unload();
  await launcher.updateComplete;
});

add_task(async function test_upgrades_preserve_sidebar_pin_choices() {
  const id = "sidebar-upgrade-pin@example.test";
  await SidebarTestUtils.ensureLauncherVisible(window);
  const sidebar = SidebarController.sidebarMain;
  const panelForExtension = () =>
    SidebarController.getExtensions().find(panel => panel.extensionId === id);
  const hasLauncherButton = () =>
    [...sidebar.extensionButtons].some(
      button => button.getAttribute("extensionId") === id
    );

  async function installVersion(version, withSidebar) {
    const manifest = {
      manifest_version: 2,
      name: "Sidebar upgrade test",
      version,
      browser_specific_settings: { gecko: { id } },
    };
    if (withSidebar) {
      manifest.sidebar_action = {
        default_panel: "sidebar.html",
        open_at_install: false,
      };
    }
    const xpi = AddonTestUtils.createTempWebExtensionFile({
      manifest,
      files: { "sidebar.html": "<!doctype html><title>Sidebar</title>" },
    });
    const [extension] = await Promise.all([
      AddonTestUtils.promiseWebExtensionStartup(id),
      AddonManager.installTemporaryAddon(xpi),
    ]);
    await TestUtils.waitForCondition(
      () => !!panelForExtension() === withSidebar,
      "The registered panel follows the upgraded manifest"
    );
    await sidebar.updateComplete;
    return extension;
  }

  try {
    await installVersion("1.0", false);
    const extension = await installVersion("2.0", true);
    is(
      extension.startupReason,
      "ADDON_UPGRADE",
      "Sidebar was added by an upgrade"
    );
    await TestUtils.waitForCondition(
      hasLauncherButton,
      "A newly introduced extension panel starts pinned"
    );

    SidebarController.toggleExtensionPin(panelForExtension().commandID);
    await TestUtils.waitForCondition(
      () => !hasLauncherButton(),
      "The user can unpin the new extension panel"
    );

    await installVersion("3.0", false);
    await installVersion("4.0", true);
    ok(panelForExtension(), "The restored panel remains available");
    ok(!hasLauncherButton(), "Restoring the panel preserves the unpin choice");
    ok(
      Services.prefs
        .getStringPref("sidebar.extensions.unpinned")
        .split(",")
        .includes(id),
      "The unpin choice survives upgrades without sidebar_action"
    );
  } finally {
    const addon = await AddonManager.getAddonByID(id);
    await addon?.uninstall();
  }
});

add_task(async function test_panel_load_cancellation() {
  const extension = ExtensionTestUtils.loadExtension({
    useAddonManager: "temporary",
    manifest: {
      sidebar_action: {
        default_panel: "panel.html",
        open_at_install: false,
      },
    },
    files: { "panel.html": "<!doctype html><title>Panel load</title>" },
  });
  const focused = sinon.spy(SidebarController, "_fireFocusedEvent");
  let win;
  const stable = Promise.withResolvers();
  let restoring;
  let toolbar;
  try {
    await extension.startup();
    const { commandID } = SidebarController.getExtensions().find(
      panel => panel.extensionId === extension.id
    );
    SidebarController.hide();

    const hidden = SidebarController.show(commandID);
    SidebarController.hide();
    Assert.equal(
      await hidden,
      false,
      "Hiding cancels an unfinished panel load"
    );
    Assert.ok(focused.notCalled, "A cancelled load does not request focus");

    const replaced = SidebarController.show(commandID);
    const current = SidebarController.show(commandID);
    Assert.equal(
      await replaced,
      false,
      "A newer load replaces the old request"
    );
    Assert.equal(await current, true, "The current request finishes opening");
    Assert.equal(
      SidebarController.browser.contentDocument.readyState,
      "complete",
      "The panel host finishes loading before show resolves"
    );
    Assert.equal(focused.callCount, 1, "Only the current panel requests focus");

    win = await BrowserTestUtils.openNewBrowserWindow();
    const controller = win.SidebarController;
    await controller.promiseInitialized;
    controller.hide();
    const wait = sinon
      .stub(controller, "waitUntilStable")
      .returns(stable.promise);
    try {
      restoring = controller.updateUIState({
        command: commandID,
        panelOpen: true,
      });
    } finally {
      wait.restore();
    }
    toolbar = sinon.spy(controller, "updateToolbarButton");
    let result = "pending";
    controller.show(commandID).then(
      value => (result = value),
      error => (result = error)
    );
    const animated = controller._showAnimated(commandID);
    // Stop navigation so the request remains pending until its owner closes.
    controller.browser.stop();
    await BrowserTestUtils.closeWindow(win);
    stable.resolve();
    await restoring;
    Assert.equal(
      await animated,
      false,
      "Window close cancels the animated request"
    );
    Assert.ok(
      toolbar.notCalled,
      "Window close cancels unfinished state restoration"
    );
    await TestUtils.waitForTick();
    Assert.equal(
      result,
      false,
      "Window close settles its unfinished panel load"
    );
  } finally {
    focused.restore();
    if (win && !win.closed) {
      await BrowserTestUtils.closeWindow(win);
    }
    stable.resolve();
    await restoring;
    toolbar?.restore();
    SidebarController.hide();
    await extension.unload();
  }
});
