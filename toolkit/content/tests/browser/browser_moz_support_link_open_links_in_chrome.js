/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

async function checkSupportLink(activate) {
  await import("chrome://global/content/elements/moz-support-link.mjs");
  let link = document.createElement("a", { is: "moz-support-link" });
  link.supportPage = "test";
  document.getElementById("navigator-toolbox").appendChild(link);
  try {
    await document.l10n.translateElements([link]);
    let url = Services.urlFormatter.formatURLPref("app.support.baseURL") + "test";
    let openedTab = BrowserTestUtils.waitForNewTab(gBrowser, url);
    activate(link, {});
    let tab = await openedTab;
    is(tab, gBrowser.selectedTab, "The support link opens in a foreground tab");
    await BrowserTestUtils.removeTab(tab);

    let openedWindow = BrowserTestUtils.waitForNewWindow({ url });
    activate(link, { shiftKey: true });
    let win = await openedWindow;
    is(win.gBrowser.currentURI.spec, url, "Shift opens the link in a new window");
    await BrowserTestUtils.closeWindow(win);
  } finally {
    link.remove();
  }
}

add_task(async function test_open_link_in_chrome_with_keyboard() {
  await checkSupportLink((link, modifiers) => {
    link.focus();
    EventUtils.synthesizeKey("KEY_Enter", modifiers);
  });
});

add_task(async function test_open_link_in_chrome_with_mouse() {
  await checkSupportLink((link, modifiers) => {
    EventUtils.synthesizeMouseAtCenter(link, modifiers);
  });
});
