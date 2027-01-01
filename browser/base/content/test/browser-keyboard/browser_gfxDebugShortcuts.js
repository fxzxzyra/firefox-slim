/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// The manifest turns gfx.webrender.debug.enable-capture off so that this runs
// the same way in builds configured with --enable-webrender-debugger, which
// enable captures by default.
add_task(async function test_capture_shortcuts_are_pref_gated() {
  is(
    document.getElementById("gfxDebugKeyset"),
    null,
    "The capture shortcuts are not registered when captures are disabled."
  );

  // The pref is a `once` mirror so it can't be flipped at runtime: register the
  // shortcuts directly instead to check the rest of the mechanism.
  registerCleanupFunction(() =>
    document.getElementById("gfxDebugKeyset")?.remove()
  );
  gGfxUtils.registerCaptureShortcuts();

  const commands = [];
  const { webrenderCapture, toggleWebrenderCaptureSequence } = gGfxUtils;
  registerCleanupFunction(() => {
    gGfxUtils.webrenderCapture = webrenderCapture;
    gGfxUtils.toggleWebrenderCaptureSequence = toggleWebrenderCaptureSequence;
  });
  gGfxUtils.webrenderCapture = () => commands.push("capture");
  gGfxUtils.toggleWebrenderCaptureSequence = () => commands.push("sequence");

  // Blur the browser so that the key event is handled by the chrome window
  // instead of being routed to the content process first. Key events sent while
  // the focus moves between the two are lost, and the key handler and the
  // command it triggers run synchronously once the event reaches the window.
  await SimpleTest.promiseFocus(window, false, true);

  EventUtils.synthesizeKey("#", { ctrlKey: true });
  EventUtils.synthesizeKey("^", { ctrlKey: true });
  Assert.deepEqual(commands, ["capture", "sequence"]);
});
