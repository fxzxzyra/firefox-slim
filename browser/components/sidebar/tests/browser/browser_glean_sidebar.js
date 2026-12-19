/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(10);

const initialTabDirection = Services.prefs.getBoolPref(VERTICAL_TABS_PREF)
  ? "vertical"
  : "horizontal";

add_setup(async () => {
  // The display/position/tabs-layout metrics are only recorded by init(), and
  // test_metrics_initialized resets FOG. Re-run init() so repeat runs in the
  // same browser session (--verify) still see them.
  SidebarController.init();
  await SidebarTestUtils.waitForInitialized(window);
  await SidebarTestUtils.ensureLauncherVisible(window);
});

registerCleanupFunction(() => {
  cleanUpExtraTabs();

  // SidebarPopupNotifications is created when chat sidebar opens.
  // Clean up here as sidebar may close before content fully loads.
  if (window.SidebarPopupNotifications) {
    window.SidebarPopupNotifications._currentAnchorElement = null;
    delete window.SidebarPopupNotifications;
  }
});

add_task(async function test_metrics_initialized() {
  const metrics = ["displaySettings", "positionSettings", "tabsLayout"];
  for (const metric of metrics) {
    Assert.notEqual(
      Glean.sidebar[metric].testGetValue(),
      null,
      `${metric} is initialized.`
    );
  }
  Services.fog.testResetFOG();
});

add_task(async function test_sidebar_expand() {
  await SidebarController.updateUIState({ launcherExpanded: false });
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, true]],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  // Vertical tabs are expanded by default
  info("Waiting for sidebar main to be expanded");
  await SidebarController.waitUntilStable();
  await BrowserTestUtils.waitForMutationCondition(
    SidebarController.sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => SidebarController.sidebarMain.expanded
  );
  info("Sidebar is expanded.");

  info("Collapse the sidebar.");

  EventUtils.synthesizeMouseAtCenter(SidebarController.toolbarButton, {});
  info("Waiting for sidebar main to be collapsed");
  await SidebarController.waitUntilStable();
  await BrowserTestUtils.waitForMutationCondition(
    SidebarController.sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => !SidebarController.sidebarMain.expanded
  );
  info("Sidebar is collapsed.");

  info("Re-expand the sidebar.");
  EventUtils.synthesizeMouseAtCenter(SidebarController.toolbarButton, {});
  info("Waiting for sidebar main to be expanded");
  await SidebarController.waitUntilStable();
  await BrowserTestUtils.waitForMutationCondition(
    SidebarController.sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => SidebarController.sidebarMain.expanded
  );
  info("Sidebar is expanded.");

  const events = Glean.sidebar.expand.testGetValue();
  Assert.equal(events?.length, 2, "Two events were reported.");

  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(
    window,
    initialTabDirection
  );
});

async function testSidebarToggle(commandID, gleanEvent, otherCommandID) {
  info(`Load the ${commandID} panel.`);
  await SidebarTestUtils.showPanel(window, commandID);

  let events = gleanEvent.testGetValue();
  Assert.equal(events?.length, 1, "One event was reported.");
  Assert.equal(
    events[0].extra.opened,
    "true",
    "Event indicates that the panel was opened."
  );

  if (otherCommandID) {
    info(`Load the ${otherCommandID} panel.`);
    await SidebarTestUtils.showPanel(window, otherCommandID);
  } else {
    info(`Unload the ${commandID} panel.`);
    SidebarTestUtils.closePanel(window);
  }

  events = gleanEvent.testGetValue();
  Assert.equal(events?.length, 2, "Two events were reported.");
  Assert.equal(
    events[1].extra.opened,
    "false",
    "Event indicates that the panel was closed."
  );
  info(`Maybe closing the ${otherCommandID || ""} panel`);
  if (otherCommandID) {
    SidebarTestUtils.closePanel(window);
  }
  Assert.ok(!SidebarController.isOpen, "Sidebar is not open");
  Assert.equal(SidebarController.currentID, "", "No current id");
  // Leave the launcher visible.
  await SidebarTestUtils.ensureLauncherVisible(window);
}

add_task(async function test_extension_sidebar_toggle() {
  info("Load an extension.");
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");

  let events = Glean.extension.sidebarToggle.testGetValue();
  Assert.equal(events.length, 1, "One event was reported.");
  const {
    extra: { opened, addon_id, addon_name, version },
  } = events[0];
  Assert.ok(opened, "Event indicates the panel was opened.");
  Assert.ok(addon_id, "Event has the extension's ID.");
  Assert.ok(addon_name, "Event has the extension's name.");
  Assert.equal(version, "new", "Event has the correct sidebar version.");

  info("Unload the extension.");
  await extension.unload();

  events = Glean.extension.sidebarToggle.testGetValue();
  Assert.equal(events?.length, 2, "Two events were reported.");
});

add_task(async function test_customize_panel_toggle() {
  await testSidebarToggle(
    "viewCustomizeSidebar",
    Glean.sidebarCustomize.panelToggle
  );
});

add_task(async function test_customize_icon_click() {
  await SidebarController.waitUntilStable();
  info("Click on the gear icon.");
  const { customizeButton } = SidebarController.sidebarMain;
  Assert.ok(
    BrowserTestUtils.isVisible(customizeButton),
    "The customize button is visible to click on"
  );
  const sideShown = BrowserTestUtils.waitForEvent(document, "SidebarShown");
  EventUtils.synthesizeMouseAtCenter(customizeButton, {});

  await sideShown;
  Assert.equal(
    SidebarController.currentID,
    "viewCustomizeSidebar",
    "The customize sidebar was opened."
  );
  const events = Glean.sidebarCustomize.iconClick.testGetValue();
  Assert.equal(events?.length, 1, "One event was reported.");

  SidebarController.hide();
});

add_task(async function test_customize_extensions_clicked() {
  info("Load an extension.");
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");

  info("Load the customize panel.");
  await SidebarController.show("viewCustomizeSidebar");
  const customizeComponent =
    SidebarController.browser.contentDocument.querySelector(
      "sidebar-customize"
    );

  info("Click on the extension link.");
  let browserLocationChanged = BrowserTestUtils.waitForLocationChange(
    window.gBrowser,
    "about:addons"
  );
  customizeComponent.extensionLink.focus();

  EventUtils.synthesizeMouseAtCenter(
    customizeComponent.extensionLink,
    {},
    SidebarController.browser.contentWindow
  );
  await browserLocationChanged;

  const events = Glean.sidebarCustomize.extensionsClicked.testGetValue();
  Assert.equal(events.length, 1, "One event was reported.");

  await extension.unload();
  SidebarController.hide();
});

async function testCustomizeSetting(
  input,
  gleanEventOrMetric,
  firstExpected,
  secondExpected
) {
  await SidebarController.show("viewCustomizeSidebar");
  const { contentDocument } = SidebarController.browser;
  const component = contentDocument.querySelector("sidebar-customize");

  info(`Toggle the setting for ${input}.`);
  // Use click as the rect in synthesizeMouseAtCenter can change for the vertical tabs toggle
  component[input].click();
  await TestUtils.waitForTick();
  let value = gleanEventOrMetric.testGetValue();
  if (Array.isArray(value)) {
    Assert.equal(value.length, 1, "One event was reported.");
    Assert.deepEqual(value[0].extra, firstExpected);
  } else {
    Assert.equal(value, firstExpected);
  }

  info(`Toggle the setting for ${input}.`);
  component[input].click();
  await TestUtils.waitForTick();
  value = gleanEventOrMetric.testGetValue();
  if (Array.isArray(value)) {
    Assert.equal(value.length, 2, "Two events were reported.");
    Assert.deepEqual(value[1].extra, secondExpected);
  } else {
    Assert.equal(value, secondExpected);
  }

  SidebarController.hide();
}

add_task(async function test_customize_sidebar_display() {
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, true]],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await testCustomizeSetting(
    "visibilityInput",
    Glean.sidebarCustomize.sidebarDisplay,
    { preference: "hide" },
    { preference: "always" }
  );
  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(
    window,
    initialTabDirection
  );
});

add_task(async function test_customize_sidebar_position() {
  await testCustomizeSetting(
    "positionInput",
    Glean.sidebarCustomize.sidebarPosition,
    { position: "right" },
    { position: "left" }
  );
});

add_task(async function test_customize_tabs_layout() {
  await testCustomizeSetting(
    "verticalTabsInput",
    Glean.sidebarCustomize.tabsLayout,
    { orientation: "vertical" },
    { orientation: "horizontal" }
  );
});

add_task(async function test_customize_firefox_settings_clicked() {
  await SidebarController.show("viewCustomizeSidebar");
  await SidebarController.waitUntilStable();
  const { contentDocument, contentWindow } = SidebarController.browser;
  const component = contentDocument.querySelector("sidebar-customize");
  let settingsLink = component.shadowRoot.querySelector("#manage-settings > a");
  settingsLink.scrollIntoView();
  EventUtils.synthesizeMouseAtCenter(settingsLink, {}, contentWindow);
  const events = Glean.sidebarCustomize.firefoxSettingsClicked.testGetValue();
  Assert.equal(events.length, 1, "One event was reported.");

  SidebarController.hide();
});

add_task(async function test_sidebar_resize() {
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, true]],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await SidebarController.show("viewCustomizeSidebar");
  const originalWidth = SidebarController._box.style.width;
  SidebarController._box.style.width = "500px";
  SidebarController._splitter.dispatchEvent(new CustomEvent("command"));

  const events = await TestUtils.waitForCondition(
    () => Glean.sidebar.resize.testGetValue(),
    "Resize events are available."
  );
  Assert.ok(events[0], "One event was reported.");
  const {
    extra: { current, previous, percentage },
  } = events[0];
  Assert.ok(current, "Current width is provided.");
  Assert.ok(previous, "Previous width is provided.");
  Assert.ok(percentage, "Window percentage is provided.");

  const metric = Glean.sidebar.width.testGetValue();
  Assert.ok(metric, "Sidebar width is recorded.");

  SidebarController._box.style.width = originalWidth;
  SidebarController.hide();
  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(
    window,
    initialTabDirection
  );
});

add_task(async function test_sidebar_display_settings() {
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, true]],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await testCustomizeSetting(
    "visibilityInput",
    Glean.sidebar.displaySettings,
    "hide",
    "always"
  );
  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(
    window,
    initialTabDirection
  );
});

add_task(async function test_sidebar_position_settings() {
  await testCustomizeSetting(
    "positionInput",
    Glean.sidebar.positionSettings,
    "right",
    "left"
  );
});

add_task(async function test_sidebar_tabs_layout() {
  await testCustomizeSetting(
    "verticalTabsInput",
    Glean.sidebar.tabsLayout,
    "vertical",
    "horizontal"
  );
});

add_task(async function test_sidebar_position_rtl_ui() {
  await BrowserTestUtils.enableRtlLocale();
  Services.fog.testResetFOG();

  // When RTL is enabled, sidebar is shown on the right by default.
  // Toggle position setting to move it to the left, then back to the right.
  await testCustomizeSetting(
    "positionInput",
    Glean.sidebarCustomize.sidebarPosition,
    { position: "left" },
    { position: "right" }
  );
  await testCustomizeSetting(
    "positionInput",
    Glean.sidebar.positionSettings,
    "left",
    "right"
  );

  await BrowserTestUtils.disableRtlLocale();
  await SidebarController.waitUntilStable();
});

async function getActionButtonElement({ view, extensionId }) {
  const overflowGroup = document.getElementById("tools-overflow-list");
  const overflowPanel = document.getElementById("sidebar-tools-overflow");

  let btnSelector = view
    ? `moz-button[view="${view}"]`
    : `moz-button[extensionId="${extensionId}"]`;
  // is the button in the overflow menu?
  let buttonEl = overflowGroup.querySelector(btnSelector);
  if (buttonEl) {
    // button is in the overflow menu, make sure its open.
    if (!overflowPanel.hasAttribute("panelopen")) {
      info(`${btnSelector} is in the overflow menu, opening it`);
      let menuShown = BrowserTestUtils.waitForEvent(
        overflowPanel,
        "popupshown"
      );
      SidebarController.sidebarMain.moreToolsButton.click();
      await menuShown;
      info(`menu open`);
    }
  } else {
    buttonEl =
      SidebarController.sidebarMain.shadowRoot.querySelector(btnSelector);
    info(`${btnSelector} not in the overflow menu, found it? ${!!buttonEl}`);
  }
  return buttonEl;
}

async function testIconClick(expanded) {
  const { sidebarMain } = SidebarController;
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, true]],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await SidebarController.waitUntilStable();

  info("Load an extension.");
  // The extensions's sidebar will open when it loads
  const extension = ExtensionTestUtils.loadExtension({ ...extData });
  await extension.startup();
  await extension.awaitMessage("sidebar");

  await SidebarController.updateUIState({
    launcherExpanded: expanded,
    panelOpen: false,
    command: "",
  });
  Assert.equal(
    SidebarController.sidebarMain.expanded,
    expanded,
    `The launcher is ${expanded ? "expanded" : "collapsed"}`
  );
  Assert.ok(!SidebarController.isOpen, "No panel is open");

  info("Click the icon for the extension.");
  info("Waiting for sidebar main to visible and extension button present");
  await BrowserTestUtils.waitForMutationCondition(
    sidebarMain,
    { subTree: true, childList: true },
    () =>
      BrowserTestUtils.isVisible(sidebarMain) && sidebarMain.extensionButtons[0]
  );
  let buttonEl = await getActionButtonElement({
    extensionId: sidebarMain.extensionButtons[0].getAttribute("extensionId"),
  });
  EventUtils.synthesizeMouseAtCenter(buttonEl, {});

  const events = Glean.sidebar.addonIconClick.testGetValue();
  Assert.equal(events?.length, 1, "One event was reported.");
  Assert.equal(
    events?.[0].extra.sidebar_open,
    `${expanded}`,
    `Event indicates the sidebar was ${expanded ? "expanded" : "collapsed"}.`
  );
  Assert.ok(events?.[0].extra.addon_id, "Event has the extension's ID.");

  info("Unload the extension.");
  await extension.unload();

  await SpecialPowers.popPrefEnv();
  await SidebarTestUtils.waitForTabstripOrientation(
    window,
    initialTabDirection
  );
  Services.fog.testResetFOG();
}

add_task(async function test_icon_click_collapsed_sidebar() {
  await testIconClick(false);
});

add_task(async function test_icon_click_expanded_sidebar() {
  await testIconClick(true);
});

async function test_pinned_tabs_activations(verticalTabs) {
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, verticalTabs]],
  });

  info("Switch to a pinned tab.");
  const pinnedTab = BrowserTestUtils.addTab(gBrowser, "https://example.com/", {
    pinned: true,
  });
  await BrowserTestUtils.switchTab(gBrowser, pinnedTab);

  const counter = verticalTabs
    ? Glean.pinnedTabs.activations.sidebar
    : Glean.pinnedTabs.activations.horizontalBar;
  Assert.equal(counter.testGetValue(), 1, "Pinned tab activation was counted.");

  gBrowser.removeTab(pinnedTab);
  await SpecialPowers.popPrefEnv();
}

add_task(async function test_pinned_tabs_activations_sidebar() {
  await test_pinned_tabs_activations(true);

  const pinEvent = Glean.pinnedTabs.pin.testGetValue()?.at(-1);
  const closeEvent = Glean.pinnedTabs.close.testGetValue()?.at(-1);
  Assert.deepEqual(
    pinEvent?.extra,
    { layout: "vertical", source: "unknown" },
    "Pin event was recorded for vertical tabs."
  );
  Assert.deepEqual(
    closeEvent?.extra,
    { layout: "vertical" },
    "Close event was recorded for vertical tabs."
  );
});

add_task(async function test_pinned_tabs_activations_horizontal_bar() {
  await test_pinned_tabs_activations(false);

  const pinEvent = Glean.pinnedTabs.pin.testGetValue()?.at(-1);
  const closeEvent = Glean.pinnedTabs.close.testGetValue()?.at(-1);
  Assert.deepEqual(
    pinEvent?.extra,
    { layout: "horizontal", source: "unknown" },
    "Pin event was recorded for horizontal tabs."
  );
  Assert.deepEqual(
    closeEvent?.extra,
    { layout: "horizontal" },
    "Close event was recorded for horizontal tabs."
  );
});

async function test_pinned_tabs_count(verticalTabs) {
  await SpecialPowers.pushPrefEnv({
    set: [[VERTICAL_TABS_PREF, verticalTabs]],
  });

  info("Add two pinned tabs.");
  const firstTab = BrowserTestUtils.addTab(gBrowser, "https://example.com/", {
    pinned: true,
  });
  const secondTab = BrowserTestUtils.addTab(gBrowser, "https://example.com/", {
    pinned: true,
  });

  const quantity = verticalTabs
    ? Glean.pinnedTabs.count.sidebar
    : Glean.pinnedTabs.count.horizontalBar;
  Assert.equal(quantity.testGetValue(), 2, "Both tabs were counted.");

  gBrowser.unpinTab(firstTab);
  Assert.equal(
    quantity.testGetValue(),
    1,
    "Count was updated after unpinning a tab."
  );

  gBrowser.removeTab(secondTab);
  Assert.equal(
    quantity.testGetValue(),
    0,
    "Count was updated after removing a pinned tab."
  );

  gBrowser.removeTab(firstTab);
  await SpecialPowers.popPrefEnv();
}

add_task(async function test_pinned_tabs_count_sidebar() {
  await test_pinned_tabs_count(true);
});

add_task(async function test_pinned_tabs_count_horizontal_bar() {
  await test_pinned_tabs_count(false);
});

add_task(async function test_pinned_tabs_pin_from_context_menu() {
  info("Open a new tab.");
  const newTab = BrowserTestUtils.addTab(gBrowser, "https://example.com/", {
    skipAnimation: true,
  });

  info("Pin the new tab using context menu.");
  const tabContextMenu = document.getElementById("tabContextMenu");
  const promiseMenuShown = BrowserTestUtils.waitForEvent(
    tabContextMenu,
    "popupshown"
  );
  EventUtils.synthesizeMouseAtCenter(newTab, {
    type: "contextmenu",
    button: 2,
  });
  await promiseMenuShown;
  const promiseTabPinned = BrowserTestUtils.waitForEvent(
    window,
    "TabPinned",
    true
  );
  const pinTabMenuItem = document.getElementById("context_pinTab");
  tabContextMenu.activateItem(pinTabMenuItem);
  await promiseTabPinned;

  const pinEvent = Glean.pinnedTabs.pin.testGetValue()?.at(-1);
  Assert.deepEqual(
    pinEvent?.extra,
    { layout: "horizontal", source: "tab_menu" },
    "Pin event was recorded with the correct telemetry source."
  );
});

// TODO: Bug 1971584 - Add test coverage for pinning and unpinning a tab from the vertical grid
