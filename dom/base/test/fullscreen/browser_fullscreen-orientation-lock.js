/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(2);

// Import helpers
Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/dom/base/test/fullscreen/fullscreen_helpers.js",
  this
);

add_setup(async function () {
  await pushPrefs(
    ["full-screen-api.transition-duration.enter", "0 0"],
    ["full-screen-api.transition-duration.leave", "0 0"],
    ["full-screen-api.allow-trusted-requests-only", false]
  );
});

async function enterFullscreenAndTryLock(browser) {
  let innerFrame = browser.browsingContext.children[0].children[0];
  let promiseFsState = waitRemoteFullscreenEnterEvents([
    [innerFrame, "innerFrame"],
  ]);
  SpecialPowers.spawn(innerFrame, [], function () {
    content.setTimeout(() => {
      content.document.getElementById("div").click();
    }, 0);
  });
  await promiseFsState;

  await SpecialPowers.spawn(innerFrame, [], async function () {
    const orientation = content.screen.orientation;
    const initialType = orientation.type;
    await orientation.lock("landscape").then(
      () => ok(false, "Screen orientation locking is unsupported"),
      error => is(error.name, "NotSupportedError", "Fullscreen permits the request")
    );
    is(orientation.type, initialType, "The rejected lock leaves orientation unchanged");
  });
  return innerFrame;
}

function checkNotFullscreen() {
  ok(!window.fullScreen, "The chrome window should not be in fullscreen");
  ok(
    !document.documentElement.hasAttribute("inDOMFullscreen"),
    "The chrome document should not be in fullscreen"
  );
}

async function checkFullscreenFrameGone(url, goAway) {
  info(`url: ${url}`);
  await BrowserTestUtils.withNewTab({ gBrowser, url }, async browser => {
    let innerFrame = await enterFullscreenAndTryLock(browser);
    let promiseFsExit = waitForFullscreenExit(document);
    await goAway(browser, innerFrame);
    await promiseFsExit;
    checkNotFullscreen();
  });
}

TEST_URLS.forEach(url => {
  add_task(async function removeFullscreenFrame() {
    await checkFullscreenFrameGone(url, browser =>
      SpecialPowers.spawn(browser, [], () => {
        content.document.querySelector("iframe").remove();
      })
    );
  });

  add_task(async function navigateFullscreenFrame() {
    await checkFullscreenFrameGone(url, (browser, innerFrame) =>
      SpecialPowers.spawn(innerFrame, [], () => {
        content.location.href = "about:blank";
      })
    );
  });

  add_task(async function closeTabWithFullscreenFrame() {
    info(`url: ${url}`);
    let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, url);
    await enterFullscreenAndTryLock(tab.linkedBrowser);
    let promiseFsExit = waitForFullscreenExit(document);
    BrowserTestUtils.removeTab(tab);
    await promiseFsExit;
    checkNotFullscreen();
  });
});
