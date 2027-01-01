"use strict";

async function withSwipeWindow(animate, task) {
  await SpecialPowers.pushPrefEnv({
    set: [["ui.swipeAnimationEnabled", animate ? 1 : 0]],
  });
  let win;
  try {
    win = await BrowserTestUtils.openNewBrowserWindow();
    await win.gBrowserInit.idleTasksFinished.promise;
    await task(win);
  } finally {
    if (win) {
      await BrowserTestUtils.closeWindow(win);
    }
    await SpecialPowers.popPrefEnv();
  }
}

const backward = Services.locale.isAppLocaleRTL
  ? SimpleGestureEvent.DIRECTION_RIGHT
  : SimpleGestureEvent.DIRECTION_LEFT;

function sendSwipe(win, type, direction = backward) {
  const event = win.document.createEvent("SimpleGestureEvent");
  event.initSimpleGestureEvent(
    type,
    false /* canBubble */,
    true /* cancelableArg */,
    win,
    0 /* detail */,
    0 /* screenX */,
    0 /* screenY */,
    0 /* clientX */,
    0 /* clientY */,
    false /* ctrlKey */,
    false /* altKey */,
    false /* shiftKey */,
    false /* metaKey */,
    0 /* button */,
    null /* relatedTarget */,
    0 /* allowedDirections */,
    direction,
    direction == SimpleGestureEvent.DIRECTION_LEFT ? 1 : -1 /* delta */
  );
  win.gGestureSupport.handleEvent(event);
  return event;
}

async function buildHistory(win) {
  const browser = win.gBrowser.selectedBrowser;
  for (const url of ["about:mozilla", "about:about"]) {
    const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
    BrowserTestUtils.startLoadingURIString(browser, url);
    await loaded;
  }
  await TestUtils.waitForCondition(() => win.gBrowser.webNavigation.canGoBack);
}

const directions = [
  SimpleGestureEvent.DIRECTION_LEFT,
  SimpleGestureEvent.DIRECTION_RIGHT,
];

add_task(async function test_swipe_without_history() {
  await withSwipeWindow(true, win => {
    for (const direction of directions) {
      const event = sendSwipe(win, "MozSwipeGestureMayStart", direction);
      ok(!event.defaultPrevented, "The browser declines the swipe");
      is(event.allowedDirections, 0, "No navigation without history");
    }
  });
});

function startSwipe(win) {
  sendSwipe(win, "MozSwipeGestureMayStart");
  sendSwipe(win, "MozSwipeGestureStart");
  sendSwipe(win, "MozSwipeGestureUpdate");
  return win.document.getElementById("historySwipeAnimationPreviousArrow");
}

add_task(async function test_swipe_without_animation() {
  await withSwipeWindow(false, async win => {
    await buildHistory(win);
    for (const direction of directions) {
      const event = sendSwipe(win, "MozSwipeGestureMayStart", direction);
      ok(event.defaultPrevented, "The browser accepts the swipe");
      is(
        event.allowedDirections,
        backward,
        "Only backward navigation is available"
      );
    }
    ok(!startSwipe(win), "Disabled animation shows no arrow");
    sendSwipe(win, "MozSwipeGestureEnd");
  });
});

add_task(async function test_swipe_with_animation() {
  await withSwipeWindow(true, async win => {
    await buildHistory(win);
    const first = startSwipe(win);
    ok(BrowserTestUtils.isVisible(first), "The back arrow is visible");
    sendSwipe(win, "MozSwipeGestureEnd");

    const second = startSwipe(win);
    ok(!first.isConnected, "A new swipe removes the fading arrow");
    ok(BrowserTestUtils.isVisible(second), "The new arrow is visible");
    sendSwipe(win, "MozSwipeGestureEnd");
    await TestUtils.waitForCondition(
      () => !second.isConnected,
      "The arrow is removed when the transition ends"
    );

    const animation = win.gHistorySwipeAnimation;
    const third = startSwipe(win);
    animation.uninit();
    ok(!third.isConnected, "Unloading removes an active arrow");
    animation.init();
    ok(BrowserTestUtils.isVisible(startSwipe(win)), "Swiping works after init");
    sendSwipe(win, "MozSwipeGestureEnd");
  });
});
