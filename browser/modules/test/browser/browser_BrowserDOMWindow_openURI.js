/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const BASE_URL = "https://example.org";

add_task(async function test_popupWindowOpensNewTabsInParent() {
  await BrowserTestUtils.withNewTab(BASE_URL, async browser => {
    const windowPromise = BrowserTestUtils.domWindowOpenedAndLoaded();
    SpecialPowers.spawn(browser, [], () => {
      content.window.open(
        content.location.href,
        "_blank",
        "height=500,width=500,menubar=no,toolbar=no,status=1,resizable=1"
      );
    });

    const win = await windowPromise;
    const context = win.browserDOMWindow.openURI(
      Services.io.newURI(BASE_URL),
      null,
      Ci.nsIBrowserDOMWindow.OPEN_NEWTAB,
      Ci.nsIBrowserDOMWindow.OPEN_NEW,
      Services.scriptSecurityManager.getSystemPrincipal()
    );
    is(
      context.topChromeWindow,
      window,
      "new tab from popup opened in original window"
    );

    gBrowser.removeTab(gBrowser.getTabForBrowser(context.embedderElement));
    await BrowserTestUtils.closeWindow(win);
  });
});
