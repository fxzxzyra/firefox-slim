"use strict";

// This test checks whether the sidebar color properties work.
const LIGHT_SALMON = "#ffa07a";

// Schedule reset to the initial sidebar state after the test.
const { SidebarTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/SidebarTestUtils.sys.mjs"
);
SidebarTestUtils.init(this);
SidebarTestUtils.restoreStateAtCleanup(window);

registerCleanupFunction(() => {
  Services.prefs.clearUserPref(
    "browser.toolbarbuttons.introduced.sidebar-button"
  );
});

async function mouseOverSidebarToExpand(reversedPosition = false) {
  await SidebarController.waitUntilStable();
  const container = SidebarController.sidebarContainer;
  EventUtils.synthesizeMouseAtCenter(container, { type: "mousemove" });
  await TestUtils.waitForCondition(
    () =>
      container.hasAttribute("sidebar-launcher-expanded") &&
      SidebarController.sidebarMain.expanded,
    "The sidebar launcher expands on hover"
  );
  const style = getComputedStyle(container);
  isnot(
    reversedPosition
      ? style.borderInlineStartStyle
      : style.borderInlineEndStyle,
    "none",
    "The edge facing the content has a border"
  );
  is(
    reversedPosition
      ? style.borderInlineStartColor
      : style.borderInlineEndColor,
    hexToCSS(LIGHT_SALMON),
    "The launcher border facing the content uses the extension theme"
  );
}

add_task(async function test_support_sidebar_colors() {
  await SidebarController.show("viewCustomizeSidebar");

  const sidebar = SidebarController.browser;
  const sidebarStyle = getComputedStyle(sidebar);
  const root = sidebar.contentDocument.documentElement;
  const pageStyle = sidebar.contentWindow.getComputedStyle(root);
  const originalBackground = sidebarStyle.backgroundColor;
  const originalText = pageStyle.color;
  const originalScheme = pageStyle.colorScheme;

  for (const [colors, scheme] of [
    [{ sidebar: "#fafad2", sidebar_text: "#2f4f4f" }, "light"],
    [{ sidebar: "#8b4513", sidebar_text: "#ffa07a" }, "dark"],
    [
      {
        sidebar: "#fffafa",
        sidebar_text: "#663399",
        sidebar_highlight: "#7cfc00",
        sidebar_highlight_text: "#ffefd5",
      },
      "light",
    ],
  ]) {
    const extension = ExtensionTestUtils.loadExtension({
      manifest: { theme: { colors } },
    });
    await extension.startup();
    try {
      const text = hexToCSS(colors.sidebar_text);
      await TestUtils.waitForCondition(
        () => pageStyle.color == text && pageStyle.colorScheme == scheme,
        "The sidebar page uses the theme text color and matching color scheme"
      );
      is(
        sidebarStyle.backgroundColor,
        hexToCSS(colors.sidebar),
        "The sidebar shows the theme background"
      );
      is(sidebarStyle.color, text, "Sidebar text uses the theme color");
      is(
        pageStyle.backgroundColor,
        "rgba(0, 0, 0, 0)",
        "The page lets the sidebar background show through"
      );
    } finally {
      await extension.unload();
    }

    await TestUtils.waitForCondition(
      () =>
        sidebarStyle.backgroundColor == originalBackground &&
        pageStyle.color == originalText &&
        pageStyle.colorScheme == originalScheme,
      "Unloading the theme restores the sidebar colors and color scheme"
    );
  }
});

add_task(async function test_support_sidebar_border_color() {
  const command = "viewCustomizeSidebar";
  info("Executing command: " + command);

  await SidebarController.show(command);

  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      theme: {
        colors: {
          sidebar_border: LIGHT_SALMON,
        },
      },
    },
  });

  await extension.startup();

  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.verticalTabs", true],
      ["sidebar.visibility", "expand-on-hover"],
      ["sidebar.position_start", true],
    ],
  });
  try {
    const sidebarPanel = document.getElementById("sidebar-box");
    const sidebarPanelCS = window.getComputedStyle(sidebarPanel);

    is(
      sidebarPanelCS.borderBlockStartColor,
      hexToCSS(LIGHT_SALMON),
      "The sidebar panel border uses the extension theme"
    );

    await mouseOverSidebarToExpand();
    SidebarController.reversePosition();
    await mouseOverSidebarToExpand(true);
  } finally {
    await SpecialPowers.popPrefEnv();
    await extension.unload();
  }
});
