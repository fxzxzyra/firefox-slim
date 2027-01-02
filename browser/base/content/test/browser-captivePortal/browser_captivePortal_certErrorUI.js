/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["captivedetect.canonicalURL", CANONICAL_URL],
      ["captivedetect.canonicalContent", CANONICAL_CONTENT],
    ],
  });
});

// This tests the alternate cert error UI when we are behind a captive portal.
add_task(async function checkCaptivePortalCertErrorUI() {
  info(
    "Checking that the alternate cert error UI is shown when we are behind a captive portal"
  );

  // Open a second window in the background. Later, we'll check that
  // when we click the button to open the captive portal tab, the tab
  // only opens in the active window and not in the background one.
  let secondWindow = await openWindowAndWaitForFocus();
  await SimpleTest.promiseFocus(window);

  await portalDetected();

  // Check that we didn't open anything in the background window.
  ensureNoPortalTab(secondWindow);

  let tab = await openCaptivePortalErrorTab();
  let browser = tab.linkedBrowser;
  let portalTab = await openCaptivePortalLoginTab(tab);

  // Check that we didn't open anything in the background window.
  ensureNoPortalTab(secondWindow);

  // Make sure clicking the "Open Login Page" button again focuses the existing portal tab.
  await BrowserTestUtils.switchTab(gBrowser, tab);
  // Passing an empty function to BrowserTestUtils.switchTab lets us wait for an arbitrary
  // tab switch.
  let portalTabPromise = BrowserTestUtils.switchTab(gBrowser, () => {});
  await clickPortalLoginButton(tab);
  let portalTab2 = await portalTabPromise;
  is(portalTab2, portalTab, "The existing portal tab should be focused.");

  // Check that we didn't open anything in the background window.
  ensureNoPortalTab(secondWindow);

  let portalTabClosing = BrowserTestUtils.waitForTabClosing(portalTab);
  let errorTabReloaded = BrowserTestUtils.waitForErrorPage(browser);

  Services.obs.notifyObservers(null, "captive-portal-login-success");
  await portalTabClosing;

  info(
    "Waiting for error tab to be reloaded after the captive portal was freed."
  );
  await errorTabReloaded;
  await SpecialPowers.spawn(browser, [], async () => {
    const root = await ContentTaskUtils.waitForCondition(
      () => content.document.querySelector("net-error-card")?.shadowRoot,
      "The error card is attached after reload"
    );
    await ContentTaskUtils.waitForCondition(
      () => root.getElementById("returnButton"),
      "The ordinary certificate actions are available"
    );
    ok(
      !root.getElementById("openPortalLoginPageButton"),
      "Login is no longer offered"
    );
  });

  await BrowserTestUtils.removeTab(tab);
  await BrowserTestUtils.closeWindow(secondWindow);
});

add_task(async function testCaptivePortalAdvancedPanel() {
  info(
    "Checking that the advanced section of the about:certerror UI is shown when we are behind a captive portal."
  );
  await portalDetected();
  let tab = await openCaptivePortalErrorTab();
  let browser = tab.linkedBrowser;

  const waitForLocationChange = (async () => {
    await BrowserTestUtils.waitForLocationChange(gBrowser, BAD_CERT_PAGE);
    info("(waitForLocationChange resolved)");
  })();
  await SpecialPowers.spawn(browser, [], async () => {
    const root = content.document.querySelector("net-error-card").shadowRoot;
    const advancedButton = root.getElementById("advanced-button");
    ok(
      !root.querySelector(".advanced-container"),
      "Certificate details start collapsed"
    );
    const clickTime = content.performance.now();
    EventUtils.synthesizeMouseAtCenter(advancedButton, {}, content);
    const advPanel = await ContentTaskUtils.waitForCondition(
      () => root.querySelector(".advanced-container"),
      "Certificate details are expanded"
    );
    ok(
      ContentTaskUtils.isVisible(root.getElementById("viewCertificate")),
      "The certificate can be viewed"
    );
    ok(
      ContentTaskUtils.isVisible(root.getElementById("errorCode")),
      "The error code can be inspected"
    );
    const advPanelExceptionButton =
      root.getElementById("exception-button").wrappedJSObject;

    function isOnCertErrorPage() {
      return ContentTaskUtils.isVisible(advPanel);
    }

    ok(isOnCertErrorPage(), "On cert error page before adding exception");
    ok(
      advPanelExceptionButton.disabled,
      "Exception button should start disabled"
    );
    EventUtils.synthesizeMouseAtCenter(advPanelExceptionButton, {}, content); // Click
    ok(
      isOnCertErrorPage(),
      "Still on cert error page because clicked too early"
    );

    // Now waitForCondition now that it's possible.
    try {
      await ContentTaskUtils.waitForCondition(
        () => !advPanelExceptionButton.disabled,
        "Wait for exception button enabled"
      );
    } catch (rejected) {
      ok(false, rejected);
      return;
    }
    ok(
      !advPanelExceptionButton.disabled,
      "Exception button should be enabled after waiting"
    );
    const msSinceClick = content.performance.now() - clickTime;
    Assert.greater(
      msSinceClick,
      1000,
      `Exception button should stay disabled for ${msSinceClick} > 1000 ms`
    );

    EventUtils.synthesizeMouseAtCenter(advPanelExceptionButton, {}, content); // Click
    info("Clicked");
  });
  await waitForLocationChange;
  info("Page reloaded after adding cert exception");

  // Clear the certificate exception.
  let certOverrideService = Cc[
    "@mozilla.org/security/certoverride;1"
  ].getService(Ci.nsICertOverrideService);
  certOverrideService.clearValidityOverride("expired.example.com", -1, {});

  info("After clearing cert override, asking for reload...");
  const waitForErrorPage = BrowserTestUtils.waitForErrorPage(browser);
  await SpecialPowers.spawn(browser, [], async () => {
    info("reload...");
    content.location.reload();
  });
  info("waitForErrorPage...");
  await waitForErrorPage;

  info("removeTab...");
  await BrowserTestUtils.removeTab(tab);
  info("Done!");
});
