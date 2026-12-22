/* Any copyright is dedicated to the Public Domain.
https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

const { SidebarState } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sidebar/SidebarState.sys.mjs"
);

const mockElement = {
  setAttribute(name, value) {
    this[name] = value;
  },
  style: { width: "200px" },
  toggleAttribute: sinon.stub(),
};
const mockLitElement = Object.assign(mockElement, {
  requestUpdate: sinon.stub(),
});

const mockGlobal = {
  document: {
    getElementById: () => mockElement,
    documentElement: { hasAttribute: () => false },
  },
  gBrowser: { tabContainer: mockElement },
};
const mockController = {
  _box: mockElement,
  _enableLauncherDragging: sinon.stub(),
  _disableLauncherDragging: sinon.stub(),
  hide: sinon.stub(),
  launcherSplitter: { toggleAttribute: sinon.stub() },
  showInitially: sinon.stub(),
  sidebarContainer: { documentGlobal: mockGlobal, style: {} },
  sidebarMain: mockLitElement,
  sidebarVisibility: "always-show",
  sidebars: new Set(["test-extension-sidebar-action"]),
  updateToolbarButton: sinon.stub(),
  requestMaxWidthUpdate: sinon.stub(),
};

add_task(async function test_restore_saved_panel_state() {
  const sidebarState = new SidebarState(mockController);

  mockController.showInitially.resetHistory();
  await sidebarState.loadCurrentState({
    panelWidth: 300,
    command: "test-extension-sidebar-action",
    panelOpen: true,
    launcherExpanded: true,
    userLauncherVisible: true,
  });

  const props = sidebarState.getProperties();
  Assert.equal(props.panelWidth, 300, "The panel was resized.");
  Assert.equal(props.launcherExpanded, true, "The launcher is expanded.");
  Assert.equal(props.userLauncherVisible, true, "The launcher is visible.");
  Assert.ok(
    mockController.showInitially.calledWith("test-extension-sidebar-action"),
    "The extension panel was shown."
  );
});

add_task(async function test_partial_state_keeps_panel_selection_closed() {
  const sidebarState = new SidebarState(mockController);

  mockController.showInitially.resetHistory();
  mockController.hide.resetHistory();
  await sidebarState.loadCurrentState({
    command: "test-extension-sidebar-action",
  });

  const props = sidebarState.getProperties();
  Assert.ok(!props.panelOpen, "A selection alone does not open the panel.");
  Assert.equal(props.userLauncherVisible, true, "The launcher is visible.");
  Assert.equal(
    props.command,
    "test-extension-sidebar-action",
    "The command matches."
  );
  Assert.ok(mockController.hide.calledOnce, "The panel remains closed.");
  Assert.ok(
    mockController.showInitially.notCalled,
    "No panel document is loaded."
  );
});

add_task(async function test_load_per_state_pinned_tabs_and_tools_heights() {
  const sidebarState = new SidebarState(mockController);

  sidebarState.loadCurrentState({
    pinnedTabsHeight: 287,
    expandedPinnedTabsHeight: 82,
    collapsedPinnedTabsHeight: 200,
    toolsHeight: 120,
    expandedToolsHeight: 60,
    collapsedToolsHeight: 90,
  });

  const props = sidebarState.getProperties();
  Assert.equal(
    props.expandedPinnedTabsHeight,
    82,
    "The expanded pinned tabs height was restored."
  );
  Assert.equal(
    props.collapsedPinnedTabsHeight,
    200,
    "The collapsed pinned tabs height was not clobbered by pinnedTabsHeight."
  );
  Assert.equal(props.pinnedTabsHeight, 287, "The pinned tabs height is kept.");
  Assert.equal(
    props.expandedToolsHeight,
    60,
    "The expanded tools height was restored."
  );
  Assert.equal(
    props.collapsedToolsHeight,
    90,
    "The collapsed tools height was not clobbered by toolsHeight."
  );
  Assert.equal(props.toolsHeight, 120, "The tools height is kept.");
});

add_task(async function test_load_hidden_panel_state() {
  const sidebarState = new SidebarState(mockController);

  sidebarState.loadCurrentState({
    command: "test-extension-sidebar-action",
    panelOpen: false,
    userLauncherVisible: true,
  });

  const props = sidebarState.getProperties();
  Assert.ok(!props.panelOpen, "The panel is marked as closed.");
  Assert.equal(props.userLauncherVisible, true, "The launcher is visible.");
  Assert.equal(
    props.command,
    "test-extension-sidebar-action",
    "The command matches."
  );
});

add_task(
  function test_transient_panel_keeps_persisted_native_selection_closed() {
    const state = new SidebarState(mockController);
    state.command = "test-extension-sidebar-action";
    mockController.sidebars.add("temporary-extension-popup");
    try {
      state.transientCommand = "temporary-extension-popup";
      state.panelOpen = true;
      Assert.equal(state.command, "temporary-extension-popup");
      Assert.equal(mockElement.sidebarcommand, "temporary-extension-popup");
      const persisted = state.getProperties();
      Assert.equal(persisted.command, "test-extension-sidebar-action");
      Assert.ok(
        !persisted.panelOpen,
        "A transient document is not adopted or restored"
      );
      state.transientCommand = "";
      state.panelOpen = false;
      Assert.equal(state.command, "test-extension-sidebar-action");
      Assert.equal(mockElement.sidebarcommand, "test-extension-sidebar-action");
    } finally {
      mockController.sidebars.delete("temporary-extension-popup");
    }
  }
);

add_task(async function test_partial_layout_update_preserves_open_panel() {
  const state = new SidebarState(mockController);
  await state.loadCurrentState({
    command: "test-extension-sidebar-action",
    panelOpen: true,
  });
  await state.loadCurrentState({ launcherExpanded: false });
  Assert.ok(state.panelOpen, "A layout update preserves the open panel.");
  Assert.equal(state.command, "test-extension-sidebar-action");
});

add_task(async function test_current_state_round_trip() {
  const state = new SidebarState(mockController);
  await state.loadCurrentState({
    command: "test-extension-sidebar-action",
    panelOpen: true,
    panelWidth: 240,
    launcherWidth: 150,
    expandedLauncherWidth: 200,
    launcherExpanded: true,
    userLauncherVisible: true,
    pinnedTabsHeight: 180,
    expandedPinnedTabsHeight: 180,
    collapsedPinnedTabsHeight: 120,
    toolsHeight: 90,
    expandedToolsHeight: 90,
    collapsedToolsHeight: 60,
  });
  const saved = JSON.parse(JSON.stringify(state.getProperties()));
  mockElement.style.width = "100px";
  const restored = new SidebarState(mockController);
  await restored.loadCurrentState(saved);
  Assert.deepEqual(
    restored.getProperties(),
    saved,
    "Current sidebar state survives serialization and restore."
  );
});
