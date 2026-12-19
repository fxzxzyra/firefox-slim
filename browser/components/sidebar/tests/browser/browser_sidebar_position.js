/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

registerCleanupFunction(() =>
  Services.prefs.clearUserPref(POSITION_SETTING_PREF)
);

add_task(async function test_sidebar_position_start() {
  const win = await BrowserTestUtils.openNewBrowserWindow();
  const { document } = win;
  const sidebar = document.getElementById("sidebar-container");
  const sidebarBox = document.getElementById("sidebar-box");
  ok(sidebar, "Sidebar is shown.");
  await sidebar.updateComplete;

  is(sidebar.style.order, "1", "Sidebar is shown at the start");
  is(sidebarBox.style.order, "3", "Sidebar is shown at the start");

  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_sidebar_position_end() {
  Services.prefs.setBoolPref(POSITION_SETTING_PREF, false);

  const win = await BrowserTestUtils.openNewBrowserWindow();
  const { document } = win;
  const sidebar = document.getElementById("sidebar-container");
  const sidebarBox = document.getElementById("sidebar-box");
  ok(sidebar, "Sidebar is shown.");
  await sidebar.updateComplete;

  is(sidebar.style.order, "7", "Sidebar is shown at the end");
  is(sidebarBox.style.order, "5", "Sidebar is shown at the end");

  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_sidebar_position_end_new_window() {
  const win = await BrowserTestUtils.openNewBrowserWindow();
  const { document } = win;
  const sidebar = document.getElementById("sidebar-container");
  const sidebarBox = document.getElementById("sidebar-box");
  ok(sidebar, "Sidebar is shown.");
  await sidebar.updateComplete;

  is(sidebar.style.order, "7", "Sidebar is shown at the end");
  is(sidebarBox.style.order, "5", "Sidebar is shown at the end");

  await BrowserTestUtils.closeWindow(win);
});

add_task(
  async function test_reverse_position_orders_retained_browser_regions() {
    const ids = [
      "sidebar-container",
      "sidebar-launcher-splitter",
      "sidebar-box",
      "sidebar-splitter",
      "tabbrowser-tabbox",
    ];
    for (const atStart of [true, false, true]) {
      Services.prefs.setBoolPref(POSITION_SETTING_PREF, atStart);
      await SidebarController.waitUntilStable();
      const order = ids.map(id =>
        Number(document.getElementById(id).style.order)
      );
      Assert.ok(
        order.every(
          (value, index) =>
            !index ||
            (atStart ? order[index - 1] < value : order[index - 1] > value)
        ),
        "Moving the sidebar reverses the launcher, panel, splitters and content together"
      );
    }
  }
);
