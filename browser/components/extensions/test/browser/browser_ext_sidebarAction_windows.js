"use strict";

let extData = {
  manifest: {
    sidebar_action: {
      default_panel: "sidebar.html",
    },
  },
  useAddonManager: "temporary",

  files: {
    "sidebar.html": `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/>
      <script src="sidebar.js"></script>
      </head>
      <body>
      A Test Sidebar
      </body></html>
    `,

    "sidebar.js": function () {
      window.onload = () => {
        browser.test.sendMessage("sidebar");
      };
    },
  },
};

add_task(async function sidebar_windows() {
  let extension = ExtensionTestUtils.loadExtension(extData);
  await extension.startup();
  // Test sidebar is opened on install
  await extension.awaitMessage("sidebar");
  ok(
    !document.getElementById("sidebar-box").hidden,
    "sidebar box is visible in first window"
  );
  // Check that the menuitem has our image styling.
  let elements = document.getElementsByClassName("webextension-menuitem");
  // ui is in flux, at time of writing we potentially have 3 menuitems, later
  // it may be two or one, just make sure one is there.
  ok(!!elements.length, "have a menuitem");
  let style = elements[0].getAttribute("style");
  ok(style.includes("webextension-menuitem-image"), "this menu has style");

  let secondSidebar = extension.awaitMessage("sidebar");

  // SidebarController relies on window.opener being set, which is normal behavior when
  // using menu or key commands to open a new browser window.
  let win = await BrowserTestUtils.openNewBrowserWindow();

  await secondSidebar;
  ok(
    !win.document.getElementById("sidebar-box").hidden,
    "sidebar box is visible in second window"
  );
  // Check that the menuitem has our image styling.
  elements = win.document.getElementsByClassName("webextension-menuitem");
  ok(!!elements.length, "have a menuitem");
  style = elements[0].getAttribute("style");
  ok(style.includes("webextension-menuitem-image"), "this menu has style");

  await extension.unload();
  await BrowserTestUtils.closeWindow(win);
});

add_task(async function sidebar_panel_per_window() {
  const {
    Management: {
      global: { windowTracker },
    },
  } = ChromeUtils.importESModule("resource://gre/modules/Extension.sys.mjs");
  const win = await BrowserTestUtils.openNewBrowserWindow();
  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      sidebar_action: {
        default_panel: "first.html",
        open_at_install: false,
      },
    },
    useAddonManager: "temporary",
    files: {
      "first.html": '<!DOCTYPE html><script src="panel.js"></script>',
      "second.html": '<!DOCTYPE html><script src="panel.js"></script>',
      "shared.html": '<!DOCTYPE html><script src="panel.js"></script>',
      "panel.js": async function () {
        const { id } = await browser.windows.getCurrent();
        browser.test.sendMessage(`panel-${id}`, location.pathname);
      },
    },
    background() {
      browser.test.onMessage.addListener(async (method, details) => {
        await browser.sidebarAction[method](details);
        browser.test.sendMessage("updated");
      });
      browser.test.sendMessage("ready");
    },
  });
  try {
    await extension.startup();
    await extension.awaitMessage("ready");
    const firstId = windowTracker.getId(window);
    const secondId = windowTracker.getId(win);
    const sidebarId = `${makeWidgetId(extension.id)}-sidebar-action`;
    async function update(method, details) {
      extension.sendMessage(method, details);
      await extension.awaitMessage("updated");
    }
    async function checkPanel(owner, path) {
      is(
        await extension.awaitMessage(`panel-${windowTracker.getId(owner)}`),
        path,
        "The window loads its own panel"
      );
    }

    await update("setPanel", { windowId: firstId, panel: "first.html" });
    await update("setPanel", { windowId: secondId, panel: "second.html" });
    await SidebarController.show(sidebarId);
    await checkPanel(window, "/first.html");
    await win.SidebarController.show(sidebarId);
    await checkPanel(win, "/second.html");

    SidebarController.hide();
    await SidebarController.show(sidebarId);
    await checkPanel(window, "/first.html");

    // Remove the window overrides before changing the global panel for both.
    await update("setPanel", { windowId: firstId, panel: null });
    await update("setPanel", { windowId: secondId, panel: null });
    await checkPanel(win, "/first.html");
    await update("setPanel", { panel: "shared.html" });
    await checkPanel(window, "/shared.html");
    await checkPanel(win, "/shared.html");

    const panel = SidebarController.browser.contentDocument.getElementById(
      "webext-panels-browser"
    );
    const innerWindowId = panel.browsingContext.currentWindowGlobal.innerWindowId;
    await update("setTitle", { windowId: firstId, title: "Updated title" });
    is(
      SidebarController.browser.contentDocument.getElementById(
        "webext-panels-browser"
      ),
      panel,
      "A title update preserves the panel browser"
    );
    is(
      panel.browsingContext.currentWindowGlobal.innerWindowId,
      innerWindowId,
      "A title update preserves the loaded panel document"
    );
  } finally {
    await extension.unload();
    await BrowserTestUtils.closeWindow(win);
  }
});
