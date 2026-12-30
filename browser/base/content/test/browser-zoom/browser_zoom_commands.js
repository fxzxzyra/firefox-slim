/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_PAGE_URL =
  "data:text/html;charset=utf-8,<body>test_zoom_levels</body>";

async function checkZoomCommands(defaultZoom, textZoom) {
  const enlarge = document.getElementById("cmd_fullZoomEnlarge");
  const reduce = document.getElementById("cmd_fullZoomReduce");
  const reset = document.getElementById("cmd_fullZoomReset");
  const toggle = document.getElementById("cmd_fullZoomToggle");

  async function checkState({ atMax = false, atMin = false, atDefault = false }) {
    await TestUtils.waitForCondition(
      () =>
        enlarge.hasAttribute("disabled") == atMax &&
        reduce.hasAttribute("disabled") == atMin &&
        reset.hasAttribute("disabled") == atDefault &&
        toggle.hasAttribute("checked") == textZoom,
      `Waiting for zoom commands at ${ZoomManager.zoom} with default ${defaultZoom} and textZoom=${textZoom}`
    );
  }

  await checkState({ atDefault: true });
  ZoomManager.zoom = defaultZoom + 0.2;
  await checkState({});
  ZoomManager.zoom = ZoomManager.MAX;
  await checkState({ atMax: true });
  ZoomManager.zoom = ZoomManager.MIN;
  await checkState({ atMin: true });
  ZoomManager.zoom = defaultZoom;
  await checkState({ atDefault: true });
}

add_task(async function test_update_browser_zoom() {
  await BrowserTestUtils.withNewTab(TEST_PAGE_URL, async () => {
    Assert.equal(await FullZoomHelper.getGlobalValue(), 1);
    await checkZoomCommands(1, false);

    await SpecialPowers.pushPrefEnv({
      set: [["browser.zoom.full", false]],
    });
    try {
      await checkZoomCommands(1, true);
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  });
});

add_task(async function test_custom_default_zoom() {
  await BrowserTestUtils.withNewTab(TEST_PAGE_URL, async () => {
    Assert.equal(await FullZoomHelper.getGlobalValue(), 1);
    try {
      await FullZoomHelper.changeDefaultZoom(200);
      await checkZoomCommands(2, false);
    } finally {
      await FullZoomHelper.changeDefaultZoom(100);
    }
  });
});

add_task(async function test_zoom_steps_follow_limits() {
  await SpecialPowers.pushPrefEnv({
    set: [["toolkit.zoomManager.zoomValues", "1.2,1,0.8,1.1,0.9"]],
  });
  try {
    Assert.deepEqual(ZoomManager.zoomValues, [0.8, 0.9, 1, 1.1, 1.2]);
    await SpecialPowers.pushPrefEnv({
      set: [
        ["zoom.minPercent", 90],
        ["zoom.maxPercent", 110],
      ],
    });
    try {
      Assert.deepEqual(ZoomManager.zoomValues, [0.9, 1, 1.1]);
      await BrowserTestUtils.withNewTab(TEST_PAGE_URL, browser => {
        ZoomManager.setZoomForBrowser(browser, 1);
        ZoomManager.enlargeForBrowser(browser);
        ZoomManager.enlargeForBrowser(browser);
        Assert.equal(ZoomManager.getZoomForBrowser(browser), 1.1);
        ZoomManager.reduceForBrowser(browser);
        ZoomManager.reduceForBrowser(browser);
        ZoomManager.reduceForBrowser(browser);
        Assert.equal(ZoomManager.getZoomForBrowser(browser), 0.9);
      });
    } finally {
      await SpecialPowers.popPrefEnv();
    }
    Assert.deepEqual(ZoomManager.zoomValues, [0.8, 0.9, 1, 1.1, 1.2]);
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
