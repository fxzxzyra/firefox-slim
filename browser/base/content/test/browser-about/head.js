ChromeUtils.defineESModuleGetters(this, {
  NetErrorParent: "moz-src:///toolkit/actors/NetErrorParent.sys.mjs",
  SEARCH_CTA_ACTIONS: "resource://gre/modules/URLKeywordAnalyzer.sys.mjs",
  SEARCH_CTA_REASONS: "resource://gre/modules/URLKeywordAnalyzer.sys.mjs",
  SearchTestUtils: "resource://testing-common/SearchTestUtils.sys.mjs",
  sinon: "resource://testing-common/Sinon.sys.mjs",
});

SearchTestUtils.init(this);

async function checkErrorPageAccessKeys(
  browser,
  buttons,
  { openAdvanced = false } = {}
) {
  const contentAccess = Services.prefs.getIntPref("ui.key.contentAccess", 5);
  const modifiers = {
    shiftKey: !!(contentAccess & 1),
    ctrlKey: !!(contentAccess & 2),
    altKey: !!(contentAccess & 4),
    metaKey: !!(contentAccess & 8),
  };

  await waitForSettledNetErrorCard(browser);
  await SpecialPowers.spawn(
    browser,
    [buttons, modifiers, openAdvanced],
    async (names, mods, expand) => {
      const card =
        content.document.querySelector("net-error-card").wrappedJSObject;
      if (expand) {
        card.advancedButton.click();
        await ContentTaskUtils.waitForCondition(
          () =>
            card.advancedContainer &&
            ContentTaskUtils.isVisible(card.advancedContainer),
          "Advanced container is visible"
        );
        await ContentTaskUtils.waitForCondition(
          () => card.exceptionButton && !card.exceptionButton.disabled,
          "Exception button is enabled after the security delay"
        );
      }

      // Capture before the card handles the click so the test cannot grant an exception.
      const keys = new Set();
      let clicked;
      function onClick(event) {
        event.stopImmediatePropagation();
        event.preventDefault();
        clicked = event.target;
      }

      card.shadowRoot.addEventListener("click", onClick, true);
      try {
        for (const name of names) {
          const button = card[name];
          Assert.ok(button, `${name} is available`);
          await ContentTaskUtils.waitForCondition(
            () => button.accessKey,
            `Waiting for ${name}'s access key`
          );
          await button.updateComplete;
          const key = button.accessKey.toLowerCase();
          Assert.ok(!keys.has(key), `${name} has a distinct access key`);
          keys.add(key);
          clicked = null;
          EventUtils.synthesizeKey(key, mods, content);
          Assert.equal(clicked, button, `Access key activates ${name}`);
        }
      } finally {
        card.shadowRoot.removeEventListener("click", onClick, true);
      }
    }
  );
}

// Force the search CTA to accept the test's default engine as a supported
// general-purpose engine. installSearchExtension() creates addon engines, which
// report isGeneralPurposeEngine=false, so without this the CTA would be
// suppressed (bug 2055637). Auto-restored at the end of the test file.
function stubSearchCTASupportedEngine() {
  const sandbox = sinon.createSandbox();
  sandbox
    .stub(NetErrorParent.prototype, "isSupportedSearchEngine")
    .returns(true);
  registerCleanupFunction(() => sandbox.restore());
}

// The search CTA decision has a deadline, which the page waits out before
// rendering without a CTA (bug 2067882). The deadline has its own tests.
function pinSearchCTADecisionDeadline() {
  const pref = "browser.netError.searchCTA.decisionTimeoutMs";
  Services.prefs.setIntPref(pref, 0);
  registerCleanupFunction(() => Services.prefs.clearUserPref(pref));
}

/**
 * Load a synthetic online dnsNotFound error page for an arbitrary failed URL,
 * including path, query string and fragment. loadNetErrorPage() only accepts a
 * bare host and only targets the primary window, so the search CTA tests need
 * this variant instead.
 *
 * The navigation runs from inside the content process because about:neterror
 * has to be reached the way a genuinely failed load reaches it, rather than by
 * a parent-initiated load.
 *
 * @param {string} failedURL The address the page reports as having failed.
 * @param {Function} task Runs with the browser showing the error.
 * @param {ChromeWindow} [win] Window to open the tab in.
 */
function withDnsErrorPage(failedURL, task, win = window) {
  return BrowserTestUtils.withNewTab(
    { gBrowser: win.gBrowser, url: "about:blank" },
    async browser => {
      const url = `about:neterror?e=dnsNotFound&u=${encodeURIComponent(failedURL)}`;
      const pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
      await SpecialPowers.spawn(browser, [url], errorUrl => {
        content.location = errorUrl;
      });
      await pageLoaded;
      return task(browser);
    }
  );
}

async function withErrorPageLinkTab(browser, clickQuery, task) {
  const { tabContainer } = browser.documentGlobal.gBrowser;
  let tab, loaded;
  function onOpen(event) {
    tab = event.target;
    if (clickQuery === "searchCTAButton") {
      loaded = BrowserTestUtils.browserLoaded(tab.linkedBrowser, {
        wantLoad: url => url !== "about:blank",
      });
    }
  }

  tabContainer.addEventListener("TabOpen", onOpen, { once: true });
  try {
    await waitForSettledNetErrorCard(browser, { clickQuery });
    await TestUtils.waitForCondition(
      () => tab && tab.linkedBrowser.currentURI.spec !== "about:blank",
      `Waiting for ${clickQuery} to open a new tab and navigate`
    );
    if (loaded) {
      await loaded;
    }
    return await task(tab);
  } finally {
    tabContainer.removeEventListener("TabOpen", onOpen);
    if (tab) {
      BrowserTestUtils.removeTab(tab);
    }
  }
}

/**
 * Wait until the net-error-card in a browser has settled, so callers can assert
 * against a stable DOM instead of repeating waitForCondition. On a page where
 * the search CTA is eligible this also waits for the parent's CTA decision,
 * since the Search button only appears once that arrives. Fluent applies its
 * DOM overlays separately, so text inserted by an overlay (for example the
 * <strong> inside a hint) still needs its own wait.
 *
 * @param {MozBrowser|BrowsingContext} browser The browser showing the error
 *   page, or the BrowsingContext of the frame showing it.
 * @param {object} [options]
 * @param {string} [options.clickQuery] Name of a net-error-card static query,
 *   for example "reloadButton", to click once the card has settled.
 */
async function waitForSettledNetErrorCard(browser, { clickQuery = null } = {}) {
  await SpecialPowers.spawn(browser, [clickQuery], async query => {
    const card = await ContentTaskUtils.waitForCondition(
      () => content.document.querySelector("net-error-card")?.wrappedJSObject,
      "The net-error-card is present"
    );
    // Eligibility, not shouldShowSearchCTA(): a frame suppresses the CTA but
    // still awaits the parent's decision, and callers assert on that decision's
    // telemetry (bug 2063091).
    if (card.isSearchCTAEligible()) {
      await ContentTaskUtils.waitForCondition(
        () => card.searchCTAResolved,
        "The search CTA decision came back from the parent"
      );
    }
    await card.updateComplete;
    if (query) {
      card[query].click();
    }
  });
}

function getCertChainAsString(certBase64Array) {
  let certChain = "";
  for (let cert of certBase64Array) {
    certChain += getPEMString(cert);
  }
  return certChain;
}

function getPEMString(derb64) {
  // Wrap the Base64 string into lines of 64 characters,
  // with CRLF line breaks (as specified in RFC 1421).
  var wrapped = derb64.replace(/(\S{64}(?!$))/g, "$1\r\n");
  return (
    "-----BEGIN CERTIFICATE-----\r\n" +
    wrapped +
    "\r\n-----END CERTIFICATE-----\r\n"
  );
}

async function injectErrorPageFrame(tab, src, sandboxed) {
  let loadedPromise = BrowserTestUtils.browserLoaded(
    tab.linkedBrowser,
    true,
    null,
    true
  );

  await SpecialPowers.spawn(
    tab.linkedBrowser,
    [src, sandboxed],
    async function (frameSrc, frameSandboxed) {
      let iframe = content.document.createElement("iframe");
      iframe.src = frameSrc;
      if (frameSandboxed) {
        iframe.setAttribute("sandbox", "allow-scripts");
      }
      content.document.body.appendChild(iframe);
    }
  );

  await loadedPromise;
  await BrowserTestUtils.waitForPaintingUnsuppressed(
    tab.linkedBrowser.browsingContext.children[0]
  );
}

/**
 * Load a synthetic online dnsNotFound error page inside an iframe, for the
 * search CTA's not-top-level gate (bug 2063091). Content cannot link to
 * about:neterror, so we make an empty frame and navigate it with privileges.
 *
 * @param {string} failedURL The address the frame reports as having failed.
 * @param {Function} task Runs with the frame's BrowsingContext and the host browser.
 */
function withDnsErrorFrame(failedURL, task) {
  const dummyPage =
    getRootDirectory(gTestPath).replace(
      "chrome://mochitests/content",
      "https://example.com"
    ) + "dummy_page.html";
  return BrowserTestUtils.withNewTab(
    { gBrowser, url: dummyPage },
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        content.document.body.appendChild(
          content.document.createElement("iframe")
        );
      });
      await TestUtils.waitForCondition(
        () => browser.browsingContext.children.length === 1,
        "The frame's BrowsingContext exists"
      );

      const url = `about:neterror?e=dnsNotFound&u=${encodeURIComponent(failedURL)}`;
      await SpecialPowers.spawn(
        browser.browsingContext.children[0],
        [url],
        u => {
          content.location = u;
        }
      );
      // Re-read the BrowsingContext afterwards: navigating to the error page can
      // swap the frame into a different process, replacing the one spawned into.
      await TestUtils.waitForCondition(
        () => browser.browsingContext.children[0]?.currentURI?.spec === url,
        "The frame is showing the synthetic error page"
      );

      return task(browser.browsingContext.children[0], browser);
    }
  );
}

async function openErrorPage(src, useFrame, sandboxed) {
  let dummyPage =
    getRootDirectory(gTestPath).replace(
      "chrome://mochitests/content",
      "https://example.com"
    ) + "dummy_page.html";

  let tab;
  if (useFrame) {
    info("Loading cert error page in an iframe");
    tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, dummyPage);
    let errorCardReady = BrowserTestUtils.waitForContentEvent(
      tab.linkedBrowser,
      "AboutNetErrorLoad",
      false,
      null,
      true
    );
    await injectErrorPageFrame(tab, src, sandboxed);
    await errorCardReady;
  } else {
    let certErrorLoaded;
    tab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      () => {
        gBrowser.selectedTab = BrowserTestUtils.addTab(gBrowser, src);
        let browser = gBrowser.selectedBrowser;
        certErrorLoaded = BrowserTestUtils.waitForErrorPage(browser);
      },
      false
    );
    info("Loading and waiting for the cert error");
    await certErrorLoaded;
  }

  return tab;
}

async function waitForBookmarksToolbarVisibility({
  win = window,
  visible,
  message,
}) {
  let result = await TestUtils.waitForCondition(
    () => {
      let toolbar = win.document.getElementById("PersonalToolbar");
      return toolbar && (visible ? !toolbar.collapsed : toolbar.collapsed);
    },
    message ||
      "waiting for toolbar to become " + (visible ? "visible" : "hidden")
  );
  ok(result, message);
  return result;
}

function isBookmarksToolbarVisible(win = window) {
  let toolbar = win.document.getElementById("PersonalToolbar");
  return !toolbar.collapsed;
}

const setSecurityCertErrorsFeltPrivacyToTrue = async () =>
  await SpecialPowers.pushPrefEnv({
    set: [["security.certerrors.felt-privacy-v1", true]],
  });
const setSecurityCertErrorsFeltPrivacyToFalse = async () =>
  await SpecialPowers.pushPrefEnv({
    set: [["security.certerrors.felt-privacy-v1", false]],
  });

async function loadNetErrorPage(errorType, hostAndPort) {
  let browser, tab;
  const url = `about:neterror?e=${errorType}&u=http%3A%2F%2F${encodeURIComponent(hostAndPort)}%2F`;
  await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    () => {
      gBrowser.selectedTab = BrowserTestUtils.addTab(gBrowser, "about:blank");
      browser = gBrowser.selectedBrowser;
      tab = gBrowser.selectedTab;
    },
    false
  );
  const pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
  SpecialPowers.spawn(browser, [url], errorUrl => {
    content.location = errorUrl;
  });
  await pageLoaded;
  return { browser, tab };
}

async function checkNetErrorPage(
  browser,
  error,
  { useCard = true, canRetry = true } = {}
) {
  await SpecialPowers.spawn(
    browser,
    [error, useCard, canRetry],
    async (expected, cardLayout, expectRetry) => {
      const doc = content.document;
      const uri = new URL(doc.documentURI);
      Assert.equal(uri.protocol, "about:");
      Assert.equal(uri.pathname, "neterror");
      Assert.equal(
        uri.searchParams.get("e"),
        expected,
        "The failed request selects the expected error"
      );
      const card = doc.querySelector("net-error-card")?.wrappedJSObject;
      Assert.equal(!!card, cardLayout, "The selected layout is active");
      await card?.getUpdateComplete();
      const retry = card
        ? card.tryAgainButton
        : doc.getElementById("neterrorTryAgainButton");
      Assert.equal(
        !!retry && ContentTaskUtils.isVisible(retry) && !retry.disabled,
        expectRetry,
        "Retry availability for " + expected
      );
    }
  );
}
