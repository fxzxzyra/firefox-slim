/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests that we show the Picture-in-Picture toggle on video
 * elements when hovering them with the mouse cursor, and that
 * clicking on them causes the Picture-in-Picture window to
 * open if the toggle isn't being occluded. This test tests videos
 * both with and without controls.
 */
add_task(async () => {
  await testToggle(TEST_PAGE, {
    "with-controls": { canToggle: true },
    "no-controls": { canToggle: true },
  });
});

add_task(async function test_mobile_user_agent_keeps_picture_in_picture() {
  await SpecialPowers.pushPrefEnv({
    set: [["general.appversion.override", "5.0 (Android)"]],
  });
  try {
    await testToggle(
      TEST_PAGE,
      { "no-controls": { canToggle: true } },
      async browser => {
        await SpecialPowers.spawn(browser, [], () => {
          // Read in the page realm so the system caller does not bypass the override.
          const appVersion = content.eval("navigator.appVersion");
          Assert.ok(
            appVersion.includes("Android"),
            "The page uses the mobile appVersion override"
          );
        });
      }
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
