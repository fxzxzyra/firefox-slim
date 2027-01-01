/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

async function checkZoomButton(fullZoom) {
  await SpecialPowers.pushPrefEnv({ set: [["browser.zoom.full", fullZoom]] });
  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser, opening: "https://example.com/", waitForStateStop: true },
      async () => {
        const button = document.getElementById("urlbar-zoom-button");
        const initialZoom = ZoomManager.zoom;
        ok(button.hidden, "No zoom indicator at the default zoom");

        await FullZoom.enlarge();
        await TestUtils.waitForCondition(
          () => !button.hidden,
          "The address bar offers to reset zoom"
        );
        const enlargedZoom = ZoomManager.zoom;
        Assert.greater(enlargedZoom, initialZoom);

        CustomizableUI.addWidgetToArea(
          "zoom-controls",
          CustomizableUI.AREA_NAVBAR
        );
        try {
          await TestUtils.waitForCondition(
            () => button.hidden,
            "Toolbar zoom controls replace the address bar indicator"
          );
        } finally {
          CustomizableUI.removeWidgetFromArea("zoom-controls");
        }
        await TestUtils.waitForCondition(
          () => !button.hidden,
          "Removing toolbar zoom controls restores the address bar indicator"
        );
        is(ZoomManager.zoom, enlargedZoom, "Toolbar changes preserve zoom");

        const reset = BrowserTestUtils.waitForEvent(
          window,
          fullZoom ? "FullZoomChange" : "TextZoomChange"
        );
        button.click();
        await reset;
        await TestUtils.waitForCondition(
          () => button.hidden,
          "The indicator disappears after reset"
        );
        is(ZoomManager.zoom, initialZoom, "The page is back at default zoom");
      }
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
}

add_task(async function testFullZoom() {
  await checkZoomButton(true);
});

add_task(async function testTextZoom() {
  await checkZoomButton(false);
});
