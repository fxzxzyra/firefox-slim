/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_openPreferences_reuses_tab() {
  await BrowserTestUtils.withNewTab("about:preferences#privacy", async () => {
    const tab = gBrowser.selectedTab;
    await openPreferences("paneGeneral");
    Assert.equal(gBrowser.selectedTab, tab, "Reuse the settings tab");
    Assert.equal(gBrowser.currentURI.spec, "about:preferences#general");

    const doc = gBrowser.selectedBrowser.contentDocument;
    const icons = new Set(
      [...doc.querySelectorAll("moz-page-nav-button[iconsrc]")].map(button =>
        button.getAttribute("iconsrc")
      )
    );
    Assert.greater(
      icons.size,
      0,
      "Settings navigation declares icon resources"
    );
    await Promise.all(
      [...icons].map(async uri => {
        const image = new doc.defaultView.Image();
        image.src = uri;
        await image.decode();
        Assert.greater(
          image.naturalWidth,
          0,
          `Settings navigation icon decodes: ${uri}`
        );
      })
    );
  });
});
