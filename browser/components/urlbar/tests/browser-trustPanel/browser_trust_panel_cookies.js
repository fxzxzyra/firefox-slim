/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { UrlClassifierTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/UrlClassifierTestUtils.sys.mjs"
);

const ROOT = "/browser/browser/base/content/test/browser-protectionsUI/";
// eslint-disable-next-line sdl/no-insecure-url
const FIRST_PARTY = "http://not-tracking.example.com";
// eslint-disable-next-line sdl/no-insecure-url
const TRACKER = "http://trackertest.org";
const THIRD_PARTY = "https://test1.example.org";
const COOKIE_PAGE = FIRST_PARTY + ROOT + "cookiePage.html";
const trackerPrincipal =
  Services.scriptSecurityManager.createContentPrincipalFromOrigin(TRACKER);

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.trackingprotection.enabled", false],
      ["privacy.trackingprotection.cryptomining.enabled", true],
      ["urlclassifier.features.cryptomining.blacklistHosts", "www.example.org"],
      [
        "urlclassifier.features.cryptomining.annotate.blacklistHosts",
        "www.example.org",
      ],
    ],
  });
  await UrlClassifierTestUtils.addTestTrackers();
  registerCleanupFunction(() => UrlClassifierTestUtils.cleanupTestTrackers());
  await UrlClassifierTestUtils.addTestHostsFromPrefs();
});

async function withCookiePage(behavior, task, url = COOKIE_PAGE) {
  await SpecialPowers.pushPrefEnv({
    set: [["network.cookie.cookieBehavior", behavior]],
  });
  try {
    await BrowserTestUtils.withNewTab(url, async browser => {
      // The panel only offers the list after a block, even for allowed cookies.
      await SpecialPowers.spawn(browser, [], async () => {
        await content
          .fetch("https://www.example.org/", {
            credentials: "omit",
            mode: "no-cors",
          })
          .catch(() => {});
      });
      await TestUtils.waitForCondition(
        () =>
          browser.getContentBlockingEvents() &
          Ci.nsIWebProgressListener.STATE_BLOCKED_CRYPTOMINING_CONTENT,
        "Waiting for a blocked cryptominer"
      );
      await task(browser);
    });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
}

async function checkCookieOrigins(expected, checkException) {
  await UrlbarTestUtils.openTrustPanel(window);
  try {
    await openTrackerList();
    await openTrackerDetails("tracking-cookies");
    const items = document.querySelectorAll(
      "#trustpanel-blocker-items .protections-popup-list-item"
    );
    Assert.deepEqual(
      Array.from(
        items,
        item => item.querySelector(".protections-popup-list-host-label").value
      ).sort(),
      [...expected].sort(),
      "The cookie list contains only the relevant origins"
    );
    if (checkException) {
      checkException(
        items[0].querySelector(".permission-popup-permission-remove-button")
      );
    }
  } finally {
    await UrlbarTestUtils.closeTrustPanel(window);
  }
}

add_task(async function testCookiePolicy() {
  const {
    BEHAVIOR_REJECT_TRACKER,
    BEHAVIOR_REJECT_FOREIGN,
    BEHAVIOR_REJECT,
    BEHAVIOR_ACCEPT,
  } = Ci.nsICookieService;
  for (let behavior of [
    BEHAVIOR_REJECT_TRACKER,
    BEHAVIOR_REJECT_FOREIGN,
    BEHAVIOR_REJECT,
    BEHAVIOR_ACCEPT,
  ]) {
    await withCookiePage(behavior, async browser => {
      const expected = [TRACKER];
      if (behavior == BEHAVIOR_REJECT) {
        expected.push(FIRST_PARTY);
      }
      await checkCookieOrigins(expected);
      if (behavior == BEHAVIOR_REJECT || behavior == BEHAVIOR_REJECT_FOREIGN) {
        expected.push(THIRD_PARTY);
      }
      for (const [message, origin] of [
        ["third-party-cookie", THIRD_PARTY],
        ["first-party-cookie", FIRST_PARTY],
      ]) {
        const events = browser.getContentBlockingEvents();
        const loaded = BrowserTestUtils.browserLoaded(
          browser,
          true,
          origin + ROOT + "cookieServer.sjs"
        );
        await SpecialPowers.spawn(browser, [message], msg =>
          content.postMessage(msg, "*")
        );
        await loaded;
        Assert.equal(
          browser.getContentBlockingEvents(),
          events,
          "The additional cookie does not change the blocking state"
        );
        await checkCookieOrigins(expected);
      }
    });
  }
});

async function revokeException(principal, type, action) {
  await checkCookieOrigins([TRACKER], button => {
    Assert.equal(
      Services.perms.testExactPermissionFromPrincipal(principal, type),
      action
    );
    Assert.ok(
      BrowserTestUtils.isVisible(button),
      "The exception can be revoked"
    );
    button.click();
    Assert.equal(
      Services.perms.testExactPermissionFromPrincipal(principal, type),
      Services.perms.UNKNOWN_ACTION
    );
  });
}

add_task(async function testCookieExceptions() {
  for (const action of [
    Services.perms.ALLOW_ACTION,
    Services.perms.DENY_ACTION,
  ]) {
    Services.perms.addFromPrincipal(trackerPrincipal, "cookie", action);
    try {
      await withCookiePage(Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER, () =>
        revokeException(trackerPrincipal, "cookie", action)
      );
    } finally {
      Services.perms.removeFromPrincipal(trackerPrincipal, "cookie");
    }
  }
});

add_task(async function testStorageAccessException() {
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "privacy.restrict3rdpartystorage.heuristic.exclude_third_party_trackers",
        false,
      ],
    ],
  });
  const type = "3rdPartyStorage^" + TRACKER;
  const principal =
    Services.scriptSecurityManager.createContentPrincipalFromOrigin(
      FIRST_PARTY
    );
  Services.perms.addFromPrincipal(
    trackerPrincipal,
    "storageAccessAPI",
    Services.perms.ALLOW_ACTION
  );
  try {
    await withCookiePage(
      Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER,
      async browser => {
        const created = BrowserTestUtils.waitForNewWindow();
        const granted = TestUtils.topicObserved(
          "perm-changed",
          (subject, data) =>
            data == "added" &&
            subject.QueryInterface(Ci.nsIPermission).type == type &&
            subject.principal.equals(principal)
        );
        await SpecialPowers.spawn(browser, [], () =>
          content.postMessage("window-open", "*")
        );
        const popup = await created;
        try {
          await granted;
          await SimpleTest.promiseFocus(window);
          await revokeException(principal, type, Services.perms.ALLOW_ACTION);
        } finally {
          const closed = BrowserTestUtils.windowClosed(popup);
          await SpecialPowers.spawn(browser, [], () =>
            content.postMessage("window-close", "*")
          );
          await closed;
        }
      }
    );
  } finally {
    Services.perms.removeFromPrincipal(principal, type);
    Services.perms.removeFromPrincipal(trackerPrincipal, "storageAccessAPI");
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function testDoublyNestedTracker() {
  await withCookiePage(
    Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER,
    () =>
      checkCookieOrigins([TRACKER], button =>
        Assert.ok(!button, "No exception for a blocked nested tracker")
      ),
    FIRST_PARTY + ROOT + "containerPage.html"
  );
});

add_task(async function testPartitionedCookies() {
  await withCookiePage(
    Ci.nsICookieService.BEHAVIOR_PARTITION_FOREIGN,
    async browser => {
      const expected = ["https://itisatracker.org"];
      await checkCookieOrigins(expected);
      for (const origin of [
        "https://example.com",
        "https://tracking.example.org",
      ]) {
        await SpecialPowers.spawn(
          browser,
          [origin + ROOT + "cookieServer.sjs?type=partitioned"],
          async url => {
            await content.fetch(url, { credentials: "include" });
          }
        );
        if (origin == "https://tracking.example.org") {
          expected.push(origin);
        }
        await checkCookieOrigins(expected);
      }
    },
    "https://example.net" + ROOT + "trackerCookiePage.html"
  );
});
