/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_openPreferences_aboutSettings() {
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "about:settings",
    },
    async () => {
      is(
        gBrowser.currentURI.spec,
        "about:settings",
        "about:settings should open normally"
      );

      //  using `openPreferencesViaOpenPreferencesAPI` would introduce an extra about:blank tab we need to take care of
      await openPreferences("paneGeneral");

      is(
        gBrowser.currentURI.spec,
        "about:settings#general",
        "openPreferences should keep about:settings"
      );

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
    }
  );
});
