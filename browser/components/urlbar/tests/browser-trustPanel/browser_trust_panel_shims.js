/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { UrlClassifierTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/UrlClassifierTestUtils.sys.mjs"
);

// Choose origin so that all tracking origins used are third-parties.
const TRACKING_PAGE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.net/browser/browser/base/content/test/browser-protectionsUI/trackingPage.html";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.enabled", true],
      ["privacy.trackingprotection.annotate_channels", true],
      ["privacy.trackingprotection.cryptomining.enabled", true],
      ["privacy.trackingprotection.socialtracking.enabled", true],
      ["privacy.trackingprotection.fingerprinting.enabled", true],
      ["privacy.socialtracking.block_cookies.enabled", true],
      // Additional denylisted hosts.
      [
        "urlclassifier.trackingAnnotationTable.testEntries",
        "tracking.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "cryptomining.example.com",
      ],
      [
        "urlclassifier.features.fingerprinting.blacklistHosts",
        "fingerprinting.example.com",
      ],
      [
        "urlclassifier.features.fingerprinting.annotate.blacklistHosts",
        "fingerprinting.example.com",
      ],
    ],
  });

  await UrlClassifierTestUtils.addTestTrackers();
  await UrlClassifierTestUtils.addTestHostsFromPrefs();
  registerCleanupFunction(async () => {
    await UrlClassifierTestUtils.cleanupTestTrackers();
  });
});

const progress = Ci.nsIWebProgressListener;
const trackers = [
  {
    category: "tracking-content",
    message: "more-tracking",
    origin: "https://itisatracker.org",
    blocked: progress.STATE_BLOCKED_TRACKING_CONTENT,
    loaded: progress.STATE_LOADED_LEVEL_1_TRACKING_CONTENT,
  },
  {
    category: "social-tracking",
    message: "socialtracking",
    origin: "https://social-tracking.example.org",
    blocked: progress.STATE_BLOCKED_SOCIALTRACKING_CONTENT,
    loaded: progress.STATE_LOADED_SOCIALTRACKING_CONTENT,
  },
  {
    category: "cryptominer",
    message: "cryptomining",
    // eslint-disable-next-line sdl/no-insecure-url
    origin: "http://cryptomining.example.com",
    blocked: progress.STATE_BLOCKED_CRYPTOMINING_CONTENT,
    loaded: progress.STATE_LOADED_CRYPTOMINING_CONTENT,
  },
  {
    category: "fingerprinter",
    message: "fingerprinting",
    origin: "https://fingerprinting.example.com",
    blocked: progress.STATE_BLOCKED_FINGERPRINTING_CONTENT,
    loaded: progress.STATE_LOADED_FINGERPRINTING_CONTENT,
  },
];

async function loadTracker(
  browser,
  { category, origin, message, blocked, loaded },
  action
) {
  let decision;
  let expected = [blocked];
  if (action != "block") {
    decision = UrlClassifierTestUtils.handleBeforeBlockChannel({
      filterOrigin: origin,
      action,
    });
    const fingerprinting = category == "fingerprinter";
    const allowed = fingerprinting
      ? progress.STATE_ALLOWED_FINGERPRINTING_CONTENT
      : progress.STATE_ALLOWED_TRACKING_CONTENT;
    const replaced = fingerprinting
      ? progress.STATE_REPLACED_FINGERPRINTING_CONTENT
      : progress.STATE_REPLACED_TRACKING_CONTENT;
    expected = [loaded, action == "allow" ? allowed : replaced];
  }
  await SpecialPowers.spawn(browser, [message], name => {
    content.postMessage(name, "*");
  });
  await decision;
  await TestUtils.waitForCondition(
    () => {
      const events = JSON.parse(browser.getContentBlockingLog())[origin];
      return expected.every(flag => events?.some(([state]) => state == flag));
    },
    "Wait for " + action + " events for " + origin
  );
}

async function checkOrigins(category, expected) {
  await UrlbarTestUtils.openTrustPanel(window);
  try {
    await openTrackerList();
    await openTrackerDetails(category);
    const items = document.querySelectorAll(
      "#trustpanel-blocker-items .protections-popup-list-item"
    );
    Assert.equal(items.length, expected.size, "One entry per origin");
    for (const item of items) {
      const origin = item.querySelector(
        ".protections-popup-list-host-label"
      ).value;
      const action = expected.get(origin);
      Assert.ok(action, origin + " appears once");
      expected.delete(origin);
      Assert.equal(
        item.classList.contains("allowed"),
        action != "block",
        "Only blocked origins lack a load event"
      );
      const indicator = item.querySelector(
        ".protections-popup-list-host-shim-allow-indicator"
      );
      Assert.equal(
        !!indicator && BrowserTestUtils.isVisible(indicator),
        action == "allow",
        "Only explicitly allowed trackers have an unblock indicator"
      );
    }
  } finally {
    await UrlbarTestUtils.closeTrustPanel(window);
  }
}

add_task(async function testTrackerDecisions() {
  for (const action of ["block", "allow", "replace"]) {
    info("Testing " + action);
    await BrowserTestUtils.withNewTab(TRACKING_PAGE, async browser => {
      for (const tracker of trackers) {
        await loadTracker(browser, tracker, action);
        const expected = new Map([[tracker.origin, action]]);
        if (tracker.category == "tracking-content") {
          // The page always blocks one tracker so the list is also available for allowed requests.
          // eslint-disable-next-line sdl/no-insecure-url
          expected.set("http://trackertest.org", "block");
          if (action == "allow") {
            const origin = "https://tracking.example.com";
            await loadTracker(
              browser,
              { ...tracker, message: "more-tracking-2", origin },
              "replace"
            );
            expected.set(origin, "replace");
          }
        }
        await checkOrigins(tracker.category, expected);
      }
    });
  }
});
