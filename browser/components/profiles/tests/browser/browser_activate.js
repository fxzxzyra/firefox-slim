/* Any copyright is dedicated to the Public Domain.
   https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

function activateProfile(state) {
  const cmdLine = Cu.createCommandLine(["--profiles-activate"], null, state);
  const handler = Cc[
    "@mozilla.org/browser/selectable-profiles-service-clh;1"
  ].createInstance(Ci.nsICommandLineHandler);
  handler.handle(cmdLine);
  Assert.equal(cmdLine.length, 0);
  return cmdLine;
}

add_task(function test_activate_existing_window() {
  const focus = sinon.spy(window, "focus");
  try {
    const initial = activateProfile(Ci.nsICommandLine.STATE_INITIAL_LAUNCH);
    Assert.ok(!initial.preventDefault);
    Assert.ok(focus.notCalled);

    const remote = activateProfile(Ci.nsICommandLine.STATE_REMOTE_AUTO);
    Assert.ok(remote.preventDefault);
    Assert.ok(focus.calledOnce);
  } finally {
    focus.restore();
  }
});

add_task(async function test_activate_without_browser_window() {
  const root = document.documentElement;
  const origType = root.getAttribute("windowtype");
  root.setAttribute("windowtype", "test:nonbrowser");
  try {
    const cmdLine = activateProfile(Ci.nsICommandLine.STATE_REMOTE_AUTO);
    Assert.ok(!cmdLine.preventDefault);

    const opened = BrowserTestUtils.waitForNewWindow();
    Cc["@mozilla.org/browser/final-clh;1"]
      .getService(Ci.nsICommandLineHandler)
      .handle(cmdLine);
    const newWindow = await opened;
    Assert.notStrictEqual(newWindow, window);
    await BrowserTestUtils.closeWindow(newWindow);
  } finally {
    root.setAttribute("windowtype", origType);
  }
});
