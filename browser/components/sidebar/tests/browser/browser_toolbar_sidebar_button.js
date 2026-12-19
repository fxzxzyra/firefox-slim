/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(setupSidebarTestPanels);

add_setup(async () => {
  // Only vertical tabs mode has expanded state
  await SpecialPowers.pushPrefEnv({
    set: [
      [VERTICAL_TABS_PREF, true],
      [
        "sidebar.main.tools",
        Object.values(SIDEBAR_TEST_EXTENSION_IDS).join(","),
      ],
    ],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  Assert.equal(
    Services.prefs.getStringPref(SIDEBAR_VISIBILITY_PREF),
    "always-show",
    "Sanity check the visibility pref when verticalTabs are enabled"
  );

  ok(
    SidebarController.sidebarMain?.expanded,
    "With verticalTabs enabled, the launcher should be initially expanded"
  );
  ok(
    BrowserTestUtils.isVisible(SidebarController.sidebarMain),
    "Sidebar launcher is visible at setup"
  );
});

add_task(async function test_toolbar_sidebar_button() {
  ok(
    document.getElementById("sidebar-button"),
    "Sidebar button is showing in the toolbar initially."
  );
  let gFuturePlacements =
    CustomizableUI.getTestOnlyInternalProp("gFuturePlacements");
  is(
    gFuturePlacements.size,
    0,
    "All future placements should be dealt with by now."
  );

  // Check it's actually present if we open a new window.
  const win = await BrowserTestUtils.openNewBrowserWindow();
  const { document: newDoc } = win;
  ok(
    newDoc.getElementById("sidebar-button"),
    "Should have button in new window"
  );
  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_expanded_state_for_always_show() {
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  const { sidebarMain, toolbarButton } = SidebarController;

  const checkExpandedState = async (
    expanded,
    component = sidebarMain,
    button = toolbarButton
  ) => {
    info(
      `Waiting for component to become ${expanded ? "expanded" : "collapsed"}`
    );
    await BrowserTestUtils.waitForMutationCondition(
      component,
      { attributes: true, attributeFilter: ["expanded"] },
      () => Boolean(component.expanded) == expanded
    );
    ok(true, expanded ? "Sidebar is expanded." : "Sidebar is collapsed.");
    info(
      `Waiting for button to become ${expanded ? "highlighted" : "not highlighted"}`
    );
    await BrowserTestUtils.waitForMutationCondition(
      button,
      { attributes: true, attributeFilter: ["checked", "expanded"] },
      () =>
        Boolean(button.checked) == expanded &&
        button.hasAttribute("expanded") == expanded
    );
    ok(
      true,
      expanded
        ? "Toolbar button is highlighted and expanded attribute is present.."
        : "Toolbar button is not highlighted and expanded attribute is absent."
    );
    Assert.deepEqual(
      document.l10n.getAttributes(button),
      {
        id: expanded
          ? "sidebar-widget-collapse-sidebar2"
          : "sidebar-widget-expand-sidebar2",
        args:
          AppConstants.platform === "macosx"
            ? { shortcut: "⌃Z" }
            : { shortcut: "Alt+Ctrl+Z" },
      },
      "Toolbar button has the correct tooltip."
    );
  };

  await checkExpandedState(true);

  info("Toggle expanded state via toolbar button.");
  EventUtils.synthesizeMouseAtCenter(toolbarButton, {}, window);
  await SidebarController.waitUntilStable();
  await checkExpandedState(false);

  info("Don't collapse the sidebar by loading a tool.");
  await SidebarController.updateUIState({
    launcherExpanded: true,
    command: "",
  });
  info("Waiting to re-initialize UI state to make the launcher expanded");
  await BrowserTestUtils.waitForMutationCondition(
    sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => Boolean(sidebarMain.expanded)
  );

  const toolButton = sidebarMain.extensionButtons[0];
  EventUtils.synthesizeMouseAtCenter(toolButton, {}, window);
  await checkExpandedState(true);
  SidebarController.hide();

  info("Load and unload a tool with the sidebar collapsed to begin with.");
  await SidebarController.updateUIState({
    launcherExpanded: false,
    command: "",
  });
  info("Waiting to re-initialize UI state to make the launcher collapsed");
  await BrowserTestUtils.waitForMutationCondition(
    sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => !sidebarMain.expanded
  );

  EventUtils.synthesizeMouseAtCenter(toolButton, {}, window);
  await checkExpandedState(false);
  SidebarController.hide();

  await SidebarController.updateUIState({
    launcherExpanded: true,
    command: "",
  });
  info("Waiting to re-initialize UI state to make the launcher expanded");
  await BrowserTestUtils.waitForMutationCondition(
    sidebarMain,
    { attributes: true, attributeFilter: ["expanded"] },
    () => Boolean(sidebarMain.expanded)
  );

  info("Check expanded state on a new window.");
  const newWin = await BrowserTestUtils.openNewBrowserWindow();
  await SidebarTestUtils.waitForTabstripOrientation(newWin, "vertical");
  await checkExpandedState(
    true,
    newWin.SidebarController.sidebarMain,
    newWin.SidebarController.toolbarButton
  );

  await BrowserTestUtils.closeWindow(newWin);
});

// Horizontal-tabs "hide sidebar" mode (launcher hidden, toolbar button toggles
// the panel) is covered by browser_hide_sidebar.js.

add_task(async function test_states_for_hide_sidebar_vertical() {
  info(
    `starting test with pref values: verticalTabs: ${Services.prefs.getBoolPref(VERTICAL_TABS_PREF)},
    visibility: ${Services.prefs.getStringPref(SIDEBAR_VISIBILITY_PREF)}`
  );
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await SpecialPowers.pushPrefEnv({
    set: [[SIDEBAR_VISIBILITY_PREF, "hide-sidebar"]],
  });
  await window.SidebarController.sidebarMain.updateComplete;
  ok(
    window.SidebarController.sidebarContainer.hidden,
    "Sidebar is hidden when visibility is set to hide-sidebar"
  );

  info("Initial state ok, opening a new browser window");
  const win = await BrowserTestUtils.openNewBrowserWindow();
  await SidebarTestUtils.waitForTabstripOrientation(win, "vertical");
  const { SidebarController } = win;
  const { sidebarContainer, sidebarMain, toolbarButton } = SidebarController;

  const checkStates = async (
    { hidden, expanded },
    container = sidebarContainer,
    component = sidebarMain,
    button = toolbarButton
  ) => {
    info(`Waiting for container to become ${hidden ? "hidden" : "not hidden"}`);
    await BrowserTestUtils.waitForMutationCondition(
      container,
      { attributes: true, attributeFilter: ["hidden"] },
      () => container.hidden == hidden
    );
    ok(
      true,
      hidden ? "Sidebar container is hidden." : "Sidebar container is shown."
    );
    info(
      `Waiting for component to be ${expanded ? "expanded" : "not expanded"}`
    );
    await BrowserTestUtils.waitForMutationCondition(
      component,
      { attributes: true, attributeFilter: ["expanded"] },
      () => Boolean(component.expanded) == expanded
    );
    ok(true, expanded ? "Sidebar is expanded." : "Sidebar is collapsed.");
    info(
      `Waiting for button to be ${hidden ? "not highlighted" : "highlighted"}`
    );
    await BrowserTestUtils.waitForMutationCondition(
      button,
      { attributes: true, attributeFilter: ["checked", "expanded"] },
      () =>
        button.checked == !hidden && button.hasAttribute("expanded") == expanded
    );
    ok(
      true,
      `Toolbar button checked state is correct and expanded attribute is ${expanded ? "present" : "absent"}.`
    );
    Assert.deepEqual(
      document.l10n.getAttributes(button),
      {
        id: hidden
          ? "sidebar-widget-show-sidebar2"
          : "sidebar-widget-hide-sidebar2",
        args:
          AppConstants.platform === "macosx"
            ? { shortcut: "⌃Z" }
            : { shortcut: "Alt+Ctrl+Z" },
      },
      "Toolbar button has the correct tooltip."
    );
  };

  // Check initial sidebar state - it should be hidden
  info("Check default hidden state in the new window.");
  await checkStates({ hidden: true, expanded: false });
  info("Show expanded sidebar using the toolbar button.");
  EventUtils.synthesizeMouseAtCenter(toolbarButton, {}, win);
  await checkStates({ hidden: false, expanded: true });
  await SidebarController.waitUntilStable();

  info("Don't collapse the sidebar by loading a tool.");
  const panelShown = BrowserTestUtils.waitForMutationCondition(
    SidebarController._box,
    { attributes: true, attributeFilter: ["hidden"] },
    () => SidebarController.isOpen
  );
  const toolButton = sidebarMain.shadowRoot.querySelector(
    `moz-button[view="${SIDEBAR_TEST_PANELS.first}"]`
  );
  if (toolButton.checkVisibility({ visibilityProperty: true })) {
    EventUtils.synthesizeMouseAtCenter(toolButton, {}, win);
  } else {
    // The launcher leaves a button it has no room for visibility:hidden with
    // its layout box intact, and the overflow menu's copies are removed and
    // recreated by the intersection observer as that menu opens, so there is
    // nothing a click can reach. Load the tool so the rest of the task runs.
    await SidebarTestUtils.showPanel(win, SIDEBAR_TEST_PANELS.first);
  }
  await panelShown;
  await SidebarController.waitUntilStable();

  await checkStates({ hidden: false, expanded: true });

  ok(SidebarController.isOpen, "Panel is open.");

  info("Close a panel using the toolbar button.");
  EventUtils.synthesizeMouseAtCenter(toolbarButton, {}, win);

  await checkStates({ hidden: true, expanded: false });
  ok(!SidebarController.isOpen, "Panel is closed.");
  await SidebarController.waitUntilStable();

  EventUtils.synthesizeMouseAtCenter(toolbarButton, {}, win);
  await checkStates({ hidden: false, expanded: true });
  info("Check states on a new window.");
  const newWin = await BrowserTestUtils.openNewBrowserWindow();
  await checkStates(
    { hidden: false, expanded: true },
    newWin.SidebarController.sidebarContainer,
    newWin.SidebarController.sidebarMain,
    newWin.SidebarController.toolbarButton
  );

  await BrowserTestUtils.closeWindow(win);
  await BrowserTestUtils.closeWindow(newWin);
  await SpecialPowers.popPrefEnv();
});

add_task(
  async function test_removed_sidebar_button_stays_removed_in_new_window() {
    CustomizableUI.removeWidgetFromArea("sidebar-button");
    let win;
    try {
      win = await BrowserTestUtils.openNewBrowserWindow();
      Assert.equal(
        win.CustomizableUI.getPlacementOfWidget("sidebar-button"),
        null,
        "A new window respects the removed toolbar widget"
      );
      const button = win.document.getElementById("sidebar-button");
      Assert.ok(
        !button || BrowserTestUtils.isHidden(button),
        "The removed sidebar widget is not visible"
      );
    } finally {
      if (win) {
        await BrowserTestUtils.closeWindow(win);
      }
      CustomizableUI.reset();
    }
  }
);

/**
 * Check that keyboard shortcut toggles sidebar
 */
add_task(async function test_keyboard_shortcut() {
  // The keyboard shortcut expands/collapses the launcher, which only has an
  // expanded state with vertical tabs. A prior test removed the sidebar button,
  // which can force horizontal tabs, so re-assert vertical tabs and always-show
  // and start from a collapsed launcher for this test.
  await SpecialPowers.pushPrefEnv({
    set: [
      [VERTICAL_TABS_PREF, true],
      [SIDEBAR_VISIBILITY_PREF, "always-show"],
    ],
  });
  await SidebarTestUtils.waitForTabstripOrientation(window, "vertical");
  await SidebarController.updateUIState({ launcherExpanded: false });

  const sidebar = document.querySelector("sidebar-main");
  const key = document.getElementById("toggleSidebarKb");

  Assert.equal(
    Services.prefs.getStringPref(SIDEBAR_VISIBILITY_PREF),
    "always-show",
    "Got expected visibility value"
  );
  Assert.ok(!sidebar.expanded, "Sidebar initially not expanded");

  key.doCommand();
  await SidebarController.waitUntilStable();

  Assert.ok(sidebar.expanded, "Sidebar expanded with keyboard");

  key.doCommand();
  await SidebarController.waitUntilStable();

  Assert.ok(!sidebar.expanded, "Closed sidebar with keyboard");
  await TestUtils.waitForCondition(
    () => Glean.sidebar.keyboardShortcut.testGetValue()?.length == 2,
    "Waiting for both keyboard shortcut events."
  );
  const events = Glean.sidebar.keyboardShortcut.testGetValue();
  Assert.equal(events.length, 2, "Got 2 keyboard events");
  Assert.equal(
    events[0].extra.panel,
    "",
    "No sidebar panels opened when expanding via keyboard shortcut"
  );
  Assert.equal(
    events[0].extra.opened,
    "true",
    "Glean event recorded that sidebar was expanded/shown with keyboard shortcut"
  );
  Assert.equal(
    events[1].extra.opened,
    "false",
    "Glean event recorded that sidebar was collapsed/hidden with keyboard shortcut"
  );
});
