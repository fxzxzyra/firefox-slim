/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const TEST_PAGE =
  "https://www.example.com/browser/browser/base/content/test/browser-protectionsUI/benignPage.html";
const ORIGIN = "https://example.org";
const FRAME_ROOT = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  ORIGIN
);

async function loadFingerprinters(browser) {
  await SpecialPowers.spawn(browser, [FRAME_ROOT], async root => {
    for (const page of [
      "canvas-fingerprinter.html",
      "font-fingerprinter.html",
    ]) {
      await new content.Promise(resolve => {
        const frame = content.document.createElement("iframe");
        frame.onload = resolve;
        frame.src = root + page;
        content.document.body.appendChild(frame);
      });
    }
  });
  await TestUtils.waitForCondition(
    () =>
      browser.getContentBlockingEvents() &
      Ci.nsIWebProgressListener.STATE_BLOCKED_SUSPICIOUS_FINGERPRINTING,
    "Wait for suspicious activity to be detected independently of protection"
  );
}

async function checkFingerprinters(win, { protectedWindow, dynamic = false }) {
  await BrowserTestUtils.withNewTab(
    { gBrowser: win.gBrowser, url: TEST_PAGE },
    async browser => {
      if (!dynamic) {
        await loadFingerprinters(browser);
      }
      await UrlbarTestUtils.openTrustPanel(win);
      try {
        const section = win.document.getElementById(
          "trustpanel-blocker-section"
        );
        if (dynamic) {
          Assert.ok(section.hidden, "No trackers before loading the frames");
          await loadFingerprinters(browser);
        }
        if (!protectedWindow) {
          Assert.ok(
            section.hidden,
            "Unprotected fingerprinting is not counted as blocked"
          );
          return;
        }
        await openTrackerList(win);
        await openTrackerDetails("fingerprinter", win);
        const labels = win.document.querySelectorAll(
          "#trustpanel-blocker-items .protections-popup-list-host-label"
        );
        Assert.deepEqual(
          Array.from(labels, label => label.value),
          [ORIGIN],
          "Canvas and font activity from one origin share a single entry"
        );
        Assert.ok(
          BrowserTestUtils.isVisible(labels[0]),
          "Fingerprinter is visible"
        );
      } finally {
        await UrlbarTestUtils.closeTrustPanel(win);
      }
    }
  );
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.fingerprinting.enabled", true],
      ["privacy.fingerprintingProtection", false],
      ["privacy.fingerprintingProtection.pbmode", true],
    ],
  });
});

add_task(async function testPrivateBrowsingProtection() {
  await checkFingerprinters(window, { protectedWindow: false });
  const win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  try {
    await checkFingerprinters(win, { protectedWindow: true });
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function testDynamicFingerprinting() {
  await SpecialPowers.pushPrefEnv({
    set: [["privacy.fingerprintingProtection", true]],
  });
  await checkFingerprinters(window, { protectedWindow: true, dynamic: true });
});
