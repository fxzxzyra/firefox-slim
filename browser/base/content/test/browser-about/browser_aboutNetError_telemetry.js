/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const NET_ERROR_PAGE = "https://does-not-exist.test";
const BAD_CERT = "https://expired.example.com/";
const AUTH_ROUTE =
  // eslint-disable-next-line sdl/no-insecure-url
  "http://example.com/browser/browser/base/content/test/browser-about/basic_auth_route.sjs";
const HTTP_AUTH_PREFS = [
  ["dom.security.https_first", false],
  ["network.http.basic_http_auth.enabled", false],
  ["browser.http.blank_page_with_error_response.enabled", true],
];

const VALID_CAPTIVE_PORTAL_STATES = [
  "unknown",
  "not_captive",
  "unlocked_portal",
  "locked_portal",
];

async function getGleanEvents(metric) {
  await Services.fog.testFlushAllChildren();
  return metric.testGetValue();
}

function assertNeterrorLoadEvent(
  event,
  { value = "dnsNotFound", is_frame = "false" } = {}
) {
  Assert.equal(event.extra.value, value, `value is ${value}`);
  Assert.equal(event.extra.is_frame, is_frame, `is_frame is ${is_frame}`);
  Assert.equal(
    event.extra.no_connectivity,
    "false",
    "no_connectivity is false"
  );
  Assert.ok(
    VALID_CAPTIVE_PORTAL_STATES.includes(event.extra.captive_portal_state),
    `captive_portal_state "${event.extra.captive_portal_state}" is a valid state`
  );
}

async function withErrorPage(
  url,
  task,
  { prefs = [], useFrame = false, useCard = true } = {}
) {
  await SpecialPowers.pushPrefEnv({
    set: [["security.certerrors.felt-privacy-v1", useCard], ...prefs],
  });
  let tab;
  try {
    await Services.fog.testFlushAllChildren();
    Services.fog.testResetFOG();
    tab = await openErrorPage(url, useFrame);
    await task(tab.linkedBrowser);
  } finally {
    if (tab) {
      BrowserTestUtils.removeTab(tab);
    }
    await SpecialPowers.popPrefEnv();
  }
}

async function clickNetErrorCardButton(browser, buttonProp) {
  await SpecialPowers.spawn(browser, [buttonProp], async prop => {
    const card =
      content.document.querySelector("net-error-card")?.wrappedJSObject;
    await card.getUpdateComplete();
    const el = await ContentTaskUtils.waitForCondition(
      () => card[prop],
      `Waiting for ${prop}`
    );
    el.click();
  });
}

function assertNeterrorClickEvent(events, errorCode) {
  Assert.equal(events.length, 1, "One click event recorded");
  Assert.equal(events[0].extra.value, errorCode, `value is ${errorCode}`);
  Assert.equal(events[0].extra.is_frame, "false", "Not in an iframe");
}

add_task(async function test_neterror_load() {
  for (const useCard of [false, true]) {
    for (const useFrame of [false, true]) {
      await withErrorPage(
        NET_ERROR_PAGE,
        async () => {
          const events = await TestUtils.waitForCondition(
            () => getGleanEvents(Glean.securityUiNeterror.loadAboutneterror),
            "Waiting for the network error load event"
          );
          Assert.equal(events.length, 1, "Exactly one load event recorded");
          assertNeterrorLoadEvent(events[0], { is_frame: String(useFrame) });
        },
        { useCard, useFrame }
      );
    }

    await withErrorPage(
      BAD_CERT,
      async () => {
        // Wait for the certificate event before checking for an unwanted network event.
        await TestUtils.waitForCondition(
          () => getGleanEvents(Glean.securityUiCerterror.loadAboutcerterror),
          "Waiting for the certificate error load event"
        );
        Assert.equal(
          Glean.securityUiNeterror.loadAboutneterror.testGetValue(),
          null,
          "No network error event for a certificate error"
        );
      },
      { useCard }
    );
  }
});

// -- Felt Privacy net-error click events --

// Test: click_try_again_button fires on a net error page
add_task(async function test_feltprivacy_neterror_click_try_again() {
  await withErrorPage(
    NET_ERROR_PAGE,
    async browser => {
      let nextErrorPage = BrowserTestUtils.waitForErrorPage(browser);

      await clickNetErrorCardButton(browser, "tryAgainButton");
      await nextErrorPage;

      let events = await TestUtils.waitForCondition(
        () => getGleanEvents(Glean.securityUiNeterror.clickTryAgainButton),
        "Waiting for clickTryAgainButton Glean event"
      );
      assertNeterrorClickEvent(events, "dnsNotFound");
    },
    { prefs: [["browser.netError.searchCTA.enabled", false]] }
  );
});

// Test: click_learn_more_link fires on a net error page
add_task(async function test_feltprivacy_neterror_click_learn_more() {
  await withErrorPage(NET_ERROR_PAGE, async browser => {
    let newTabPromise = BrowserTestUtils.waitForNewTab(gBrowser);

    await clickNetErrorCardButton(browser, "learnMoreLink");
    const learnMoreTab = await newTabPromise;
    try {
      let events = await TestUtils.waitForCondition(
        () => getGleanEvents(Glean.securityUiNeterror.clickLearnMoreLink),
        "Waiting for clickLearnMoreLink Glean event"
      );
      assertNeterrorClickEvent(events, "dnsNotFound");
    } finally {
      BrowserTestUtils.removeTab(learnMoreTab);
    }
  });
});

// Test: click_advanced_button fires on a net error page
add_task(async function test_feltprivacy_neterror_click_advanced_button() {
  await withErrorPage(
    AUTH_ROUTE,
    async browser => {
      await clickNetErrorCardButton(browser, "advancedButton");

      let events = await TestUtils.waitForCondition(
        () => getGleanEvents(Glean.securityUiNeterror.clickAdvancedButton),
        "Waiting for clickAdvancedButton Glean event"
      );
      assertNeterrorClickEvent(events, "basicHttpAuthDisabled");
    },
    { prefs: HTTP_AUTH_PREFS }
  );
});

// Test: click_return_button_adv fires on a net error page
add_task(async function test_feltprivacy_neterror_click_return_button_adv() {
  await withErrorPage(
    AUTH_ROUTE,
    async browser => {
      let navPromise = BrowserTestUtils.browserLoaded(browser);

      await clickNetErrorCardButton(browser, "returnButton");
      await navPromise;

      let events = await TestUtils.waitForCondition(
        () => getGleanEvents(Glean.securityUiNeterror.clickReturnButtonAdv),
        "Waiting for clickReturnButtonAdv Glean event"
      );
      assertNeterrorClickEvent(events, "basicHttpAuthDisabled");
    },
    { prefs: HTTP_AUTH_PREFS }
  );
});
