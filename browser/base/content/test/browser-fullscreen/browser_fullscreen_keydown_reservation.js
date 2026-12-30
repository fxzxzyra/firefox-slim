/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_keydown_event_reservation_toggling_fullscreen() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["full-screen-api.transition-duration.enter", "0 0"],
      ["full-screen-api.transition-duration.leave", "0 0"],
    ],
  });

  for (const useRequestFullscreen of [true, false]) {
    await BrowserTestUtils.withNewTab(
      "https://example.org/browser/browser/base/content/test/browser-fullscreen/fullscreen.html",
      async browser => {
        await SimpleTest.promiseFocus(browser);
        await SpecialPowers.spawn(browser, [], () => {
          content.wrappedJSObject.f11Count = 0;
          content.addEventListener("keydown", event => {
            if (event.key === "F11") {
              content.wrappedJSObject.f11Count++;
            }
          });
        });

        const entered = BrowserTestUtils.waitForEvent(window, "fullscreen");
        if (useRequestFullscreen) {
          await DOMFullscreenTestUtils.changeFullscreen(browser, true);
        } else {
          EventUtils.synthesizeKey("KEY_F11", {});
        }
        await entered;

        const count = () =>
          SpecialPowers.spawn(browser, [], () => content.wrappedJSObject.f11Count);
        const beforeExit = await count();
        if (!useRequestFullscreen) {
          is(beforeExit, 1, "Content receives F11 when entering fullscreen");
        }

        const exited = BrowserTestUtils.waitForEvent(window, "fullscreen");
        EventUtils.synthesizeKey("KEY_F11", {});
        await exited;
        is(await count(), beforeExit, "Content does not receive F11 on exit");
      }
    );
  }
});
