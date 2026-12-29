/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/**
 * Tests for the fallback behavior during error resolution.
 *
 * These tests verify two scenarios:
 * 1. A registered SSL error resolves to its own config ID.
 * 2. An unregistered error does not trigger the nssFailure2 fallback when
 *    gErrorCode is a registered error other than "nssFailure2".
 */

const TLS10_PAGE = "https://tls1.example.com/";

async function openErrorTab(url) {
  let browser;
  let tab;
  let pageLoaded;
  await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    () => {
      gBrowser.selectedTab = BrowserTestUtils.addTab(gBrowser, url);
      browser = gBrowser.selectedBrowser;
      tab = gBrowser.selectedTab;
      pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
    },
    false
  );
  await pageLoaded;
  return { browser, tab };
}

// Verify that a registered SSL error resolves directly to its own config,
// not to the nssFailure2 fallback.
add_task(async function test_registered_ssl_error() {
  info(
    "Testing that SSL_ERROR_RX_RECORD_TOO_LONG resolves to its own registry ID"
  );

  await SpecialPowers.pushPrefEnv({
    set: [
      ["security.tls.version.min", 3],
      ["security.tls.version.max", 4],
    ],
  });

  const { browser, tab } = await openErrorTab(TLS10_PAGE);
  registerCleanupFunction(() => {
    if (tab.isConnected) {
      BrowserTestUtils.removeTab(tab);
    }
  });

  await SpecialPowers.spawn(browser, [], async () => {
    const doc = content.document;
    Assert.ok(
      doc.documentURI.startsWith("about:neterror"),
      "Should be on the error page"
    );

    const netErrorCard = await ContentTaskUtils.waitForCondition(
      () => doc.querySelector("net-error-card")?.wrappedJSObject,
      "net-error-card should be present"
    );
    await netErrorCard.getUpdateComplete();

    // Call resolveErrorID directly with a mocked SSL_ERROR_RX_RECORD_TOO_LONG
    // input. initializeRegistry populates the full registry so that scenario 1
    // (direct match) correctly resolves the registered error.
    const { resolveErrorID, getResolvedErrorConfig } =
      ChromeUtils.importESModule(
        "chrome://global/content/errors/error-lookup.mjs"
      );
    const { initializeRegistry } = ChromeUtils.importESModule(
      "chrome://global/content/errors/error-registry.mjs"
    );
    initializeRegistry();
    Assert.equal(
      resolveErrorID({
        errorCodeString: "SSL_ERROR_RX_RECORD_TOO_LONG",
        gErrorCode: "nssFailure2",
        noConnectivity: false,
      }),
      "SSL_ERROR_RX_RECORD_TOO_LONG",
      "Should resolve to the registered error, not fall back to nssFailure2"
    );

    // An unregistered SSL error falling through to nssFailure2 should expose
    // its runtime errorCodeString via mapCustomNetErrorConfigToParams.
    const UNREGISTERED_CODE = "SSL_ERROR_DECRYPT_ERROR_ALERT";
    const mockErrorInfo = new content.Object();
    mockErrorInfo.errorCodeString = UNREGISTERED_CODE;
    netErrorCard.errorInfo = mockErrorInfo;

    const config = getResolvedErrorConfig("nssFailure2", {
      hostname: "example.com",
      errorInfo: mockErrorInfo,
      noConnectivity: false,
      offline: false,
    });
    const params = netErrorCard.mapCustomNetErrorConfigToParams(
      config.customNetError,
      config
    );
    Assert.equal(
      params.errorCode,
      UNREGISTERED_CODE,
      "mapCustomNetErrorConfigToParams should use the runtime errorCodeString for unregistered SSL errors"
    );
  });

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_no_fallback_for_non_nssFailure2_gErrorCode() {
  info(
    "Testing that deniedPortAccess resolves directly to its own registry ID"
  );
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.security.https_first", false],
      ["network.security.ports.banned.override", ""],
    ],
  });

  // eslint-disable-next-line sdl/no-insecure-url
  const { browser, tab } = await openErrorTab("http://example.com:25");
  registerCleanupFunction(() => {
    if (tab.isConnected) {
      BrowserTestUtils.removeTab(tab);
    }
  });

  await SpecialPowers.spawn(browser, [], async () => {
    const doc = content.document;
    const uri = new content.URL(doc.documentURI);
    Assert.equal(uri.pathname, "neterror", "Blocked ports open the error page");
    Assert.equal(uri.searchParams.get("e"), "deniedPortAccess");
    const netErrorCard = await ContentTaskUtils.waitForCondition(
      () => doc.querySelector("net-error-card")?.wrappedJSObject,
      "net-error-card should be present for deniedPortAccess"
    );
    await netErrorCard.getUpdateComplete();

    Assert.equal(
      netErrorCard.resolvedErrorId,
      "deniedPortAccess",
      "resolvedErrorId should be deniedPortAccess"
    );
  });

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});
