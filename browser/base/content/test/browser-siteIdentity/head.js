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
  const popup = win.document.getElementById("trustpanel-popup");
  try {
    await lazy.UrlbarTestUtils.openTrustPanelSubview(
      win,
      "trustpanel-securityInformationView"
    );
    await check(popup);
  } finally {
    if (popup.state === "open") {
      await lazy.UrlbarTestUtils.closeTrustPanel(win);
    }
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
      popup.querySelectorAll('[support-page="mixed-content"]')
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

async function addCertificateException(browser, url) {
  const failed = BrowserTestUtils.waitForErrorPage(browser);
  BrowserTestUtils.startLoadingURIString(
    browser,
    url,
    Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_CACHE
  );
  await failed;

  const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
  await SpecialPowers.spawn(browser, [], async () => {
    const element = content.document.querySelector("net-error-card");
    const card = element.wrappedJSObject;
    await card.getUpdateComplete();

    async function click(button) {
      button.scrollIntoView({ block: "center" });
      await EventUtils.promiseElementReadyForUserInput(button, content);
      EventUtils.synthesizeMouseAtCenter(button, {}, content);
    }

    await click(card.advancedButton);
    await ContentTaskUtils.waitForMutationCondition(
      element.shadowRoot,
      { childList: true, subtree: true, attributes: true },
      () => card.exceptionButton && !card.exceptionButton.disabled
    );
    await click(card.exceptionButton);
  });
  await loaded;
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
