"use strict";

add_task(async function test_homepageIdentity() {
  for (const [homepage, secureUI] of [
    ["about:preferences", true],
    ["about:home", false],
  ]) {
    await SpecialPowers.pushPrefEnv({
      set: [
        ["browser.startup.homepage", homepage],
        ["browser.startup.page", 1],
      ],
    });

    let win = OpenBrowserWindow();
    try {
      await BrowserTestUtils.firstBrowserLoaded(win, false);
      let browser = win.gBrowser.selectedBrowser;
      Assert.equal(
        browser.currentURI.spec,
        homepage,
        "Loaded the configured homepage"
      );
      Assert.equal(
        win.document
          .getElementById("identity-box")
          .classList.contains("chromeUI"),
        secureUI,
        `The identity indicator reflects the privileges of ${homepage}`
      );
      if (!secureUI) {
        Assert.ok(
          !browser.contentPrincipal.isSystemPrincipal,
          "The home page loads without system privileges"
        );
      }
    } finally {
      await BrowserTestUtils.closeWindow(win);
    }
  }
});
