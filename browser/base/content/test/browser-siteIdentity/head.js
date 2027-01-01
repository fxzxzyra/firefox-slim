const lazy = {};
ChromeUtils.defineLazyGetter(lazy, "UrlbarTestUtils", () => {
  const { UrlbarTestUtils: module } = ChromeUtils.importESModule(
    "resource://testing-common/UrlbarTestUtils.sys.mjs"
  );
  module.init(this);
  return module;
});

async function withSecurityView(win, check) {
  await lazy.UrlbarTestUtils.openTrustPanel(win);
  try {
    await lazy.UrlbarTestUtils.openTrustPanelSubview(
      win,
      "trustpanel-securityInformationView"
    );
    await check(win.document.getElementById("trustpanel-popup"));
  } finally {
    await lazy.UrlbarTestUtils.closeTrustPanel(win);
  }
}

function openPermissionPopup() {
  gPermissionPanel._initializePopup();
  let mainView = document.getElementById("permission-popup-mainView");
  let viewShown = BrowserTestUtils.waitForEvent(mainView, "ViewShown");
  gPermissionPanel.openPopup();
  return viewShown;
}

function getIdentityMode(aWindow = window) {
  return aWindow.document.getElementById("identity-box").className;
}

// Compares the security state of the page with what is expected
function isSecurityState(browser, expectedState) {
  let ui = browser.securityUI;
  if (!ui) {
    ok(false, "No security UI to get the security state");
    return;
  }

  const wpl = Ci.nsIWebProgressListener;

  // determine the security state
  let isSecure = ui.state & wpl.STATE_IS_SECURE;
  let isBroken = ui.state & wpl.STATE_IS_BROKEN;
  let isInsecure = ui.state & wpl.STATE_IS_INSECURE;

  let actualState;
  if (isSecure && !(isBroken || isInsecure)) {
    actualState = "secure";
  } else if (isBroken && !(isSecure || isInsecure)) {
    actualState = "broken";
  } else if (isInsecure && !(isSecure || isBroken)) {
    actualState = "insecure";
  } else {
    actualState = "unknown";
  }

  is(
    expectedState,
    actualState,
    "Expected state " +
      expectedState +
      " and the actual state is " +
      actualState +
      "."
  );
}

async function assertMixedContentBlockingState(browser, states) {
  const { passiveLoaded, activeLoaded, activeBlocked } = states;
  const { state } = browser.securityUI;
  const wpl = Ci.nsIWebProgressListener;
  is(
    !!(state & wpl.STATE_BLOCKED_MIXED_ACTIVE_CONTENT),
    activeBlocked,
    "Active content blocked"
  );
  is(
    !!(state & wpl.STATE_LOADED_MIXED_ACTIVE_CONTENT),
    activeLoaded,
    "Active content loaded"
  );
  is(
    !!(state & wpl.STATE_LOADED_MIXED_DISPLAY_CONTENT),
    passiveLoaded,
    "Passive content loaded"
  );

  await withSecurityView(browser.ownerGlobal, popup => {
    const links = Array.from(
      popup.querySelectorAll(".identity-popup-mcb-learn-more")
    ).filter(link => BrowserTestUtils.isVisible(link));
    const hasWarning = activeLoaded || activeBlocked || passiveLoaded;
    is(
      links.length,
      hasWarning ? 1 : 0,
      "One help link per mixed content warning"
    );
    if (hasWarning && links.length) {
      const warning = links[0].closest("[when-mixedcontent]");
      const tokens = warning.getAttribute("when-mixedcontent").split(" ");
      is(
        tokens.includes("active-loaded"),
        activeLoaded,
        "Warning identifies loaded active content"
      );
      is(
        tokens.includes("active-blocked"),
        activeBlocked && !activeLoaded,
        "Warning identifies blocked active content"
      );
      is(
        tokens.includes("passive-loaded"),
        passiveLoaded && !activeLoaded,
        "Warning identifies loaded passive content"
      );
    }
  });
}

/**
 * Click an element in the error page loaded in the selected browser.
 *
 * synthesizeMouseAtCenter() dispatches at viewport coordinates without
 * scrolling or waiting for a paint, so the click is lost unless the element is
 * laid out, in view and already known to APZ.
 * promiseElementReadyForUserInput() round-trips a mousemove through real hit
 * testing and throws if the element never becomes interactive, so a lost click
 * is reported rather than left to time out the test.
 *
 * @param {string} selector Selector for the element, or for the custom element
 *   hosting it when shadowProperty is passed.
 * @param {string} [shadowProperty] Property of the element matched by selector
 *   holding the element to click, for buttons in <net-error-card>'s shadow
 *   root.
 */
async function clickErrorPageElement(selector, shadowProperty) {
  await SpecialPowers.spawn(
    gBrowser.selectedBrowser,
    [selector, shadowProperty],
    async (contentSelector, contentShadowProperty) => {
      let element = content.document.querySelector(contentSelector);
      if (contentShadowProperty) {
        const host = element.wrappedJSObject;
        await host.getUpdateComplete();
        element = host[contentShadowProperty];
      }
      element.scrollIntoView({ block: "center" });
      await EventUtils.promiseElementReadyForUserInput(element, content);
      EventUtils.synthesizeMouseAtCenter(element, {}, content);
    }
  );
}

/**
 * Wait until the exception button of the error page can be clicked.
 *
 * @param {boolean} feltPrivacyV1 Whether the felt privacy error page is
 *   enabled.
 */
async function waitForExceptionButtonEnabled(feltPrivacyV1) {
  await SpecialPowers.spawn(
    gBrowser.selectedBrowser,
    [feltPrivacyV1],
    async prefFeltPrivacyV1 => {
      if (prefFeltPrivacyV1) {
        const netErrorCardElement =
          content.document.querySelector("net-error-card");
        const netErrorCard = netErrorCardElement.wrappedJSObject;
        // The exception button is not rendered until the advanced panel is
        // revealed, and is disabled until ten animation frames later.
        await ContentTaskUtils.waitForMutationCondition(
          netErrorCardElement.shadowRoot,
          { childList: true, subtree: true, attributes: true },
          () =>
            netErrorCard.exceptionButton &&
            !netErrorCard.exceptionButton.disabled
        );
        return;
      }
      const advancedPanel = content.document.getElementById(
        "badCertAdvancedPanel"
      );
      const exceptionButton = content.document.getElementById(
        "exceptionDialogButton"
      );
      // The exception button starts out enabled and is only disabled once
      // revealing the advanced panel begins, so waiting on the button alone
      // would return before the panel has been revealed at all.
      await ContentTaskUtils.waitForMutationCondition(
        advancedPanel,
        { attributes: true, subtree: true },
        () => !advancedPanel.hidden && !exceptionButton.disabled
      );
    }
  );
}

async function loadBadCertPage(url, feltPrivacyV1) {
  const loaded = BrowserTestUtils.waitForErrorPage(gBrowser.selectedBrowser);
  const loadFlagsSkipCache =
    Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_PROXY |
    Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_CACHE;
  BrowserTestUtils.startLoadingURIString(
    gBrowser.selectedBrowser,
    url,
    loadFlagsSkipCache
  );
  await loaded;

  if (feltPrivacyV1) {
    await clickErrorPageElement("net-error-card", "advancedButton");
    await waitForExceptionButtonEnabled(feltPrivacyV1);
    await clickErrorPageElement("net-error-card", "exceptionButton");
  } else {
    await clickErrorPageElement("#advancedButton");
    await waitForExceptionButtonEnabled(feltPrivacyV1);
    await clickErrorPageElement("#exceptionDialogButton");
  }

  await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
}

// nsITLSServerSocket needs a certificate with a corresponding private key
// available. In mochitests, the certificate with the common name "Mochitest
// client" has such a key.
async function getTestServerCertificate() {
  const certDB = Cc["@mozilla.org/security/x509certdb;1"].getService(
    Ci.nsIX509CertDB
  );
  for (const cert of await certDB.getCerts()) {
    if (cert.commonName == "Mochitest client") {
      return cert;
    }
  }
  return null;
}
