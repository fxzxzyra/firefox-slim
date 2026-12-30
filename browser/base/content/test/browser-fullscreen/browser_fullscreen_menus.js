/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_fullscreen_menu_and_shortcut() {
  const item = document.getElementById("fullScreenItem");
  item.render();

  function checkState(fullscreen) {
    is(window.fullScreen, fullscreen, "Window fullscreen state");
    is(item.hasAttribute("checked"), fullscreen, "Menu reflects window state");
    ok(item.getAttribute("acceltext"), "Menu shows the fullscreen shortcut");
  }

  async function toggle(action, fullscreen) {
    const changed = BrowserTestUtils.waitForEvent(window, "fullscreen");
    action();
    await changed;
    checkState(fullscreen);
  }

  const clickMenu = () => item.click();
  const pressF11 = () => EventUtils.synthesizeKey("KEY_F11", {});
  checkState(false);
  await toggle(clickMenu, true);
  await toggle(pressF11, false);
  await toggle(pressF11, true);
  await toggle(clickMenu, false);
});
