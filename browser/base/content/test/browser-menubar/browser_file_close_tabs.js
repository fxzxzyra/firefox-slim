/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_menu_close_selected_tabs() {
  const remaining = gBrowser.selectedTab;
  const first = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  const second = await BrowserTestUtils.openNewForegroundTab(gBrowser);
  gBrowser.addToMultiSelectedTabs(first);
  gBrowser.addToMultiSelectedTabs(second);
  is(gBrowser.multiSelectedTabsCount, 2, "Two tabs are selected");

  const { closeTab } = await openFileMenu(window);
  closeTab.doCommand();
  await simulateMenuClosed(document.getElementById("menu_FilePopup"));
  await TestUtils.waitForCondition(() => gBrowser.tabs.length == 1);
  is(gBrowser.selectedTab, remaining, "Only the unselected tab remains");
});

add_task(async function test_menu_close_items_with_vertical_tabs() {
  await SpecialPowers.pushPrefEnv({
    set: [["sidebar.verticalTabs", true]],
  });
  await BrowserTestUtils.waitForMutationCondition(
    gNavToolbox,
    { attributeFilter: ["tabs-hidden"] },
    () => gNavToolbox.hasAttribute("tabs-hidden")
  );

  let { closeTab, closeWindow } = await openFileMenu(window);
  ok(!closeWindow.hidden, "Close Window is shown with vertical tabs");
  ok(!closeTab.hidden, "Close Tab is available with vertical tabs");
  await simulateMenuClosed(document.getElementById("menu_FilePopup"));

  await SpecialPowers.popPrefEnv();
});

add_task(async function test_menu_close_items_in_popup() {
  await SpecialPowers.pushPrefEnv({
    set: [["dom.disable_open_during_load", false]],
  });
  let newWin = BrowserTestUtils.waitForNewWindow();
  await SpecialPowers.spawn(gBrowser.selectedBrowser, [], () => {
    content.open("about:blank", "", "popup");
  });
  let win = await newWin;

  let { closeTab, closeWindow } = await openFileMenu(win);
  ok(closeWindow.hidden, "Close Window is hidden in a popup");
  ok(!closeTab.hidden, "The close command is available in a popup");
  await simulateMenuClosed(win.document.getElementById("menu_FilePopup"));

  await BrowserTestUtils.closeWindow(win);
  await SpecialPowers.popPrefEnv();
});

async function openFileMenu(win) {
  let doc = win.document;
  await simulateMenuOpen(doc.getElementById("menu_FilePopup"));
  return {
    closeTab: doc.getElementById("menu_close"),
    closeWindow: doc.getElementById("menu_closeWindow"),
  };
}

async function simulateMenuOpen(menu) {
  let { MouseEvent } = menu.documentGlobal;
  return new Promise(resolve => {
    menu.addEventListener("popupshown", resolve, { once: true });
    menu.dispatchEvent(new MouseEvent("popupshowing", { bubbles: true }));
    menu.dispatchEvent(new MouseEvent("popupshown", { bubbles: true }));
  });
}

async function simulateMenuClosed(menu) {
  let { MouseEvent } = menu.documentGlobal;
  return new Promise(resolve => {
    menu.addEventListener("popuphidden", resolve, { once: true });
    menu.dispatchEvent(new MouseEvent("popuphiding", { bubbles: true }));
    menu.dispatchEvent(new MouseEvent("popuphidden", { bubbles: true }));
  });
}
