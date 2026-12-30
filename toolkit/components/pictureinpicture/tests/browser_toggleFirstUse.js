/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

function firstUseStyles(position) {
  const hidden = [
    position == "left" ? ".pip-icon-label > .pip-icon" : ".pip-wrapper > .pip-icon",
  ];
  function stage(opacity) {
    return {
      opacities: {
        ".pip-small": 0,
        ".pip-wrapper": opacity,
        ".pip-expanded": 1,
      },
      hidden,
    };
  }
  return {
    rootID: "pictureInPictureToggle",
    stages: {
      hoverVideo: stage(DEFAULT_TOGGLE_OPACITY),
      hoverToggle: stage(1),
    },
  };
}

add_task(async function test_first_use_then_compact_toggle() {
  for (const position of ["left", "right"]) {
    for (const videoID of ["with-controls", "no-controls"]) {
      await SpecialPowers.pushPrefEnv({
        set: [
          [TOGGLE_POSITION_PREF, position],
          [HAS_USED_PREF, false],
        ],
      });
      try {
        await testToggle(TEST_PAGE, {
          [videoID]: {
            canToggle: true,
            toggleStyles: firstUseStyles(position),
            shouldSeeClickEventAfterToggle: videoID == "no-controls",
          },
        });
        Assert.ok(
          Services.prefs.getBoolPref(HAS_USED_PREF),
          "Opening Picture-in-Picture records the first use"
        );
        await testToggle(TEST_PAGE, { [videoID]: { canToggle: true } });
      } finally {
        await SpecialPowers.popPrefEnv();
      }
    }
  }
});
