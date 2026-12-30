/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_forced_colors_in_chrome() {
  await SpecialPowers.pushPrefEnv({
    set: [["ui.useAccessibilityTheme", 1]],
  });

  ok(
    !matchMedia("(forced-colors: active)").matches,
    "forced-colors: active shouldn't match in chrome"
  );
  ok(
    !matchMedia("(forced-colors)").matches,
    "The browser UI keeps its system colors with an accessibility theme"
  );
});
