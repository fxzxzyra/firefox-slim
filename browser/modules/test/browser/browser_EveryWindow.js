/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { EveryWindow } = ChromeUtils.importESModule(
  "resource:///modules/EveryWindow.sys.mjs"
);

function trackWindows(id) {
  let opened = [];
  let closed = [];
  Assert.ok(
    EveryWindow.registerCallback(
      id,
      win => opened.push(win),
      (win, closing) => closed.push({ win, closing })
    )
  );
  return { opened, closed };
}

add_task(async function test_existing_and_future_windows() {
  const first = "EveryWindow:test:1";
  const second = "EveryWindow:test:2";
  let win = await BrowserTestUtils.openNewBrowserWindow();
  try {
    let a = trackWindows(first);
    let b = trackWindows(second);
    Assert.ok(
      !EveryWindow.registerCallback(
        first,
        () => {},
        () => {}
      )
    );
    for (let { opened } of [a, b]) {
      Assert.ok(opened.includes(window));
      Assert.ok(opened.includes(win));
    }

    EveryWindow.unregisterCallback(first);
    for (let target of [window, win]) {
      Assert.equal(
        a.closed.filter(entry => entry.win === target && !entry.closing).length,
        1
      );
    }
    let replacement = trackWindows(first);
    let next = await BrowserTestUtils.openNewBrowserWindow();
    await BrowserTestUtils.closeWindow(next);
    Assert.ok(!a.opened.includes(next));
    for (let { opened, closed } of [replacement, b]) {
      Assert.equal(opened.filter(w => w === next).length, 1);
      Assert.equal(closed.length, 1);
      Assert.equal(closed[0].win, next);
      Assert.ok(closed[0].closing);
    }

    EveryWindow.unregisterCallback(second, false);
    Assert.equal(b.closed.length, 1, "Optional cleanup was skipped");
  } finally {
    EveryWindow.unregisterCallback(first);
    EveryWindow.unregisterCallback(second);
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function test_register_during_startup() {
  const id = "EveryWindow:startup";
  let removed, active;
  function beforeShow() {
    removed = trackWindows(id);
    EveryWindow.unregisterCallback(id);
    active = trackWindows(id);
  }

  Services.obs.addObserver(beforeShow, "browser-window-before-show");
  let win;
  try {
    win = await BrowserTestUtils.openNewBrowserWindow();
    Assert.ok(
      !removed.opened.includes(win),
      "No pending initialization after unregistering"
    );
    Assert.ok(!removed.closed.some(entry => entry.win === win));
    Assert.equal(
      active.opened.filter(w => w === win).length,
      1,
      "Initialized once after startup"
    );
  } finally {
    Services.obs.removeObserver(beforeShow, "browser-window-before-show");
    EveryWindow.unregisterCallback(id);
    if (win) {
      await BrowserTestUtils.closeWindow(win);
    }
  }
});
