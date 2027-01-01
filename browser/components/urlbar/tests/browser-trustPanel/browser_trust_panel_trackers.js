/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  PermissionTestUtils: "resource://testing-common/PermissionTestUtils.sys.mjs",
  UrlClassifierTestUtils:
    "resource://testing-common/UrlClassifierTestUtils.sys.mjs",
});

const TEST_PAGE =
  "https://www.example.com/browser/browser/components/urlbar/tests/browser-trustPanel/emailTrackingPage.html";
const EMAIL_TRACKER = "https://email-tracking.example.org";
const TRACKER = "https://itisatracker.org";

add_setup(async function () {
  await UrlClassifierTestUtils.addTestTrackers();
  registerCleanupFunction(() => UrlClassifierTestUtils.cleanupTestTrackers());
  await SpecialPowers.pushPrefEnv({
    set: [
      ["network.cookie.cookieBehavior", Ci.nsICookieService.BEHAVIOR_ACCEPT],
      ["privacy.trackingprotection.enabled", true],
      ["privacy.trackingprotection.emailtracking.enabled", true],
    ],
  });
});

async function checkTrackerList(expected, category = "tracking-content") {
  await UrlbarTestUtils.openTrustPanel(window);
  try {
    if (!expected.length) {
      Assert.ok(
        document.getElementById("trustpanel-blocker-section").hidden,
        "No blocked trackers to report"
      );
      return;
    }
    await openTrackerList();
    Assert.ok(
      document.querySelector(
        `#trustpanel-blocked [data-l10n-id="trustpanel-list-label-${category}"]`
      ),
      "The tracker category is listed under blocked trackers"
    );
    await openTrackerDetails(category);
    const items = document.querySelectorAll(
      "#trustpanel-blocker-items .protections-popup-list-item"
    );
    Assert.equal(items.length, expected.length, "One entry per tracker");
    for (const [origin, allowed] of expected) {
      const item = Array.from(items).find(
        row =>
          row.querySelector(".protections-popup-list-host-label").value ==
          origin
      );
      Assert.ok(
        item && BrowserTestUtils.isVisible(item),
        origin + " is listed"
      );
      if (allowed !== undefined) {
        Assert.equal(
          item.classList.contains("allowed"),
          allowed,
          origin + " has the expected protection state"
        );
      }
    }
  } finally {
    await UrlbarTestUtils.closeTrustPanel(window);
  }
}

async function addTracker(browser, origin, blocked) {
  await SpecialPowers.spawn(browser, [origin], url => {
    const frame = content.document.createElement("iframe");
    frame.src = url;
    content.document.body.appendChild(frame);
  });
  const flag = blocked
    ? Ci.nsIWebProgressListener.STATE_BLOCKED_TRACKING_CONTENT
    : Ci.nsIWebProgressListener.STATE_LOADED_LEVEL_1_TRACKING_CONTENT;
  await TestUtils.waitForCondition(
    () =>
      JSON.parse(browser.getContentBlockingLog())[origin]?.some(
        ([state]) => state & flag
      ),
    "Wait for the added tracker to be classified"
  );
}

add_task(async function testIndependentTrackingPreferences() {
  await SpecialPowers.pushPrefEnv({
    set: [["privacy.trackingprotection.emailtracking.enabled", false]],
  });
  await BrowserTestUtils.withNewTab(TEST_PAGE, async browser => {
    await checkTrackerList([]);
    await addTracker(browser, TRACKER, true);
    await checkTrackerList([[TRACKER, false]]);
    const secondTracker = "https://trackertest.org";
    await addTracker(browser, secondTracker, true);
    await checkTrackerList([
      [TRACKER, false],
      [secondTracker, false],
    ]);
  });
  await SpecialPowers.popPrefEnv();

  await SpecialPowers.pushPrefEnv({
    set: [["privacy.trackingprotection.enabled", false]],
  });
  await BrowserTestUtils.withNewTab(TEST_PAGE, async browser => {
    await addTracker(browser, TRACKER, false);
    await checkTrackerList([
      [EMAIL_TRACKER, false],
      [TRACKER, true],
    ]);
  });
  await SpecialPowers.popPrefEnv();
});

add_task(async function testSiteException() {
  const uri = Services.io.newURI(TEST_PAGE);
  PermissionTestUtils.add(
    uri,
    "trackingprotection",
    Services.perms.ALLOW_ACTION
  );
  try {
    await BrowserTestUtils.withNewTab(TEST_PAGE, async browser => {
      await addTracker(browser, TRACKER, false);
      await checkTrackerList([]);
    });
  } finally {
    PermissionTestUtils.remove(uri, "trackingprotection");
  }

  await BrowserTestUtils.withNewTab(TEST_PAGE, async browser => {
    await checkTrackerList([[EMAIL_TRACKER, false]]);
    await addTracker(browser, TRACKER, true);
    await checkTrackerList([
      [EMAIL_TRACKER, false],
      [TRACKER, false],
    ]);
  });
});

add_task(async function testPrivateSiteExceptions() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.enabled", false],
      ["privacy.trackingprotection.pbmode.enabled", true],
      ["privacy.trackingprotection.annotate_channels", true],
      [
        "network.cookie.cookieBehavior.pbmode",
        Ci.nsICookieService.BEHAVIOR_ACCEPT,
      ],
    ],
  });

  const url = "https://example.net/";
  async function checkProtection(win, enabled, blocked) {
    const browser = win.gBrowser.selectedBrowser;
    await addTracker(browser, TRACKER, blocked);
    await UrlbarTestUtils.openTrustPanel(win);
    try {
      Assert.equal(
        win.document.getElementById("trustpanel-toggle").pressed,
        enabled,
        "The toggle reflects this window's site exception"
      );
      if (blocked) {
        await openTrackerList(win);
        await openTrackerDetails("tracking-content", win);
        Assert.equal(
          win.document.querySelector(
            "#trustpanel-blocker-items .protections-popup-list-host-label"
          ).value,
          TRACKER,
          "The private window lists the blocked origin"
        );
      }
    } finally {
      await UrlbarTestUtils.closeTrustPanel(win);
    }
  }

  async function withPrivateTab(task) {
    const win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
    try {
      await BrowserTestUtils.openNewForegroundTab(win.gBrowser, url);
      await task(win);
    } finally {
      const exited = TestUtils.topicObserved("last-pb-context-exited");
      await BrowserTestUtils.closeWindow(win);
      await exited;
    }
  }

  try {
    await withPrivateTab(async win => {
      await checkProtection(win, true, true);
      await toggleETP(win.gBrowser.selectedTab);
      await checkProtection(win, false, false);
      await BrowserTestUtils.withNewTab(url, async () => {
        await SimpleTest.promiseFocus(window);
        await checkProtection(window, true, false);
      });
    });
    await withPrivateTab(win => checkProtection(win, true, true));
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function testSocialTracking() {
  const page =
    // eslint-disable-next-line sdl/no-insecure-url
    "http://example.com/browser/browser/base/content/test/browser-protectionsUI/trackingPage.html";
  const origin = "https://social-tracking.example.org";
  const {
    STATE_BLOCKED_SOCIALTRACKING_CONTENT,
    STATE_COOKIES_BLOCKED_SOCIALTRACKER,
    STATE_COOKIES_LOADED_SOCIALTRACKER,
  } = Ci.nsIWebProgressListener;

  async function checkSocialTracker(flag, blocked) {
    await BrowserTestUtils.withNewTab(page, async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        content.postMessage("socialtracking", "*");
      });
      await TestUtils.waitForCondition(
        () =>
          JSON.parse(browser.getContentBlockingLog())[origin]?.some(
            ([state]) => state & flag
          ),
        "Wait for the social tracking decision"
      );
      await checkTrackerList(blocked ? [[origin]] : [], "social-tracking");
    });
  }

  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.enabled", false],
      ["privacy.trackingprotection.socialtracking.enabled", false],
      ["privacy.socialtracking.block_cookies.enabled", true],
      [
        "network.cookie.cookieBehavior",
        Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER,
      ],
    ],
  });
  await checkSocialTracker(STATE_COOKIES_BLOCKED_SOCIALTRACKER, true);

  const uri = Services.io.newURI("https://example.com");
  PermissionTestUtils.add(
    uri,
    "trackingprotection",
    Services.perms.ALLOW_ACTION
  );
  try {
    await checkSocialTracker(STATE_COOKIES_LOADED_SOCIALTRACKER, false);
  } finally {
    PermissionTestUtils.remove(uri, "trackingprotection");
  }

  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.socialtracking.enabled", true],
      ["network.cookie.cookieBehavior", Ci.nsICookieService.BEHAVIOR_ACCEPT],
    ],
  });
  await checkSocialTracker(STATE_BLOCKED_SOCIALTRACKING_CONTENT, true);

  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.socialtracking.enabled", false],
      ["privacy.socialtracking.block_cookies.enabled", false],
    ],
  });
  await checkSocialTracker(STATE_COOKIES_LOADED_SOCIALTRACKER, false);
});
