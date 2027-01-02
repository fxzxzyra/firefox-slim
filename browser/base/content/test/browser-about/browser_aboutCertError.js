/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// This is testing the aboutCertError page (Bug 1207107).

const GOOD_PAGE = "https://example.com/";
const GOOD_PAGE_2 = "https://example.org/";
const BAD_CERT = "https://expired.example.com/";
const UNKNOWN_ISSUER = "https://self-signed.example.com";
const BAD_STS_CERT =
  "https://badchain.include-subdomains.pinning.example.com:443";
const { TabStateFlusher } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs"
);

add_task(async function checkReturnToAboutHome() {
  info(
    "Loading a bad cert page directly and making sure 'return to previous page' goes to about:home"
  );
  for (let useFrame of [false, true]) {
    let tab = await openErrorPage(BAD_CERT, useFrame);
    let browser = tab.linkedBrowser;
    await SpecialPowers.spawn(browser, [], () => {
      content.document.notifyUserGestureActivation();
    });

    is(browser.webNavigation.canGoBack, false, "!webNavigation.canGoBack");
    is(
      browser.webNavigation.canGoForward,
      false,
      "!webNavigation.canGoForward"
    );

    // Populate the shistory entries manually, since it happens asynchronously
    // and the following tests will be too soon otherwise.
    await TabStateFlusher.flush(browser);
    let { entries } = JSON.parse(SessionStore.getTabState(tab));
    is(entries.length, 1, "there is one shistory entry");

    info("Clicking the go back button on about:certerror");
    let bc = browser.browsingContext;
    if (useFrame) {
      bc = bc.children[0];
    }
    let locationChangePromise = BrowserTestUtils.waitForLocationChange(
      gBrowser,
      "about:home"
    );

    await SpecialPowers.spawn(bc, [useFrame], async subFrame => {
      const card = await ContentTaskUtils.waitForCondition(
        () => content.document.querySelector("net-error-card")?.wrappedJSObject,
        "Waiting for net-error-card"
      );
      await card.getUpdateComplete();
      const button = card.returnButton;

      const root = button.getRootNode();
      if (subFrame) {
        Assert.notEqual(
          root.activeElement,
          button,
          "Subframes do not take focus"
        );
      } else {
        await ContentTaskUtils.waitForCondition(
          () => root.activeElement === button,
          "The return button takes initial focus"
        );
      }
      // Going back to about:newtab can cause a process flip.
      button.scrollIntoView(true);
      EventUtils.synthesizeMouseAtCenter(button, {}, content);
    });

    await locationChangePromise;

    is(browser.webNavigation.canGoBack, true, "webNavigation.canGoBack");
    is(
      browser.webNavigation.canGoForward,
      false,
      "!webNavigation.canGoForward"
    );
    is(gBrowser.currentURI.spec, "about:home", "Went back");

    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function checkReturnToPreviousPage() {
  for (const useFrame of [false, true]) {
    const tab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      GOOD_PAGE
    );
    const browser = tab.linkedBrowser;
    try {
      await SpecialPowers.spawn(browser, [], () => {
        content.document.notifyUserGestureActivation();
      });
      if (useFrame) {
        const loaded = BrowserTestUtils.browserLoaded(
          browser,
          false,
          GOOD_PAGE_2
        );
        BrowserTestUtils.startLoadingURIString(browser, GOOD_PAGE_2);
        await loaded;
        await injectErrorPageFrame(tab, BAD_CERT);
      } else {
        const failed = BrowserTestUtils.waitForErrorPage(browser);
        BrowserTestUtils.startLoadingURIString(browser, BAD_CERT);
        await failed;
      }
      Assert.ok(browser.webNavigation.canGoBack);
      Assert.ok(!browser.webNavigation.canGoForward);
      // Populate the shistory entries manually, since it happens asynchronously
      // and the following tests will be too soon otherwise.
      await TabStateFlusher.flush(browser);
      const { entries } = JSON.parse(SessionStore.getTabState(tab));
      Assert.equal(entries.length, 2, "There are two history entries");

      const shown = BrowserTestUtils.waitForContentEvent(
        browser,
        "pageshow",
        true
      );
      const context = browser.browsingContext;
      await SpecialPowers.spawn(
        useFrame ? context.children[0] : context,
        [],
        async () => {
          const doc = content.document;
          const card = doc.querySelector("net-error-card").wrappedJSObject;
          await card.getUpdateComplete();
          card.returnButton.click();
        }
      );
      await shown;
      Assert.ok(!browser.webNavigation.canGoBack);
      Assert.ok(browser.webNavigation.canGoForward);
      Assert.equal(browser.currentURI.spec, GOOD_PAGE, "Went back");
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  }
});

// This checks that the appinfo.appBuildID starts with a date string,
// which is required for the misconfigured system time check.
add_task(async function checkAppBuildIDIsDate() {
  let appBuildID = Services.appinfo.appBuildID;
  let year = parseInt(appBuildID.substr(0, 4), 10);
  let month = parseInt(appBuildID.substr(4, 2), 10);
  let day = parseInt(appBuildID.substr(6, 2), 10);

  Assert.ok(year >= 2016 && year <= 2100, "appBuildID contains a valid year");
  Assert.ok(month >= 1 && month <= 12, "appBuildID contains a valid month");
  Assert.ok(day >= 1 && day <= 31, "appBuildID contains a valid day");
});

async function checkCertificateViewer(tab, chain, commonName) {
  const browser = tab.linkedBrowser;
  const uri = new URL(browser.currentURI.spec);
  Assert.equal(uri.protocol + uri.pathname, "about:certificate");
  Assert.deepEqual(
    uri.searchParams.getAll("cert"),
    chain,
    "The viewer receives the failed handshake chain in order"
  );
  await SpecialPowers.spawn(browser, [commonName], async name => {
    await ContentTaskUtils.waitForCondition(() => {
      const section = content.document.querySelector("certificate-section");
      const group = section?.shadowRoot?.querySelector("info-group");
      const items = group?.shadowRoot?.querySelectorAll("info-item") ?? [];
      return Array.from(items).some(
        item => item.shadowRoot?.querySelector(".info")?.textContent == name
      );
    }, "The viewer shows the server certificate subject");
  });
}

async function checkAdvancedDetails(
  url,
  errorCode,
  useFrame,
  sandboxed = false
) {
  info(`Checking ${url} (frame=${useFrame}, sandboxed=${sandboxed})`);
  const tab = await openErrorPage(url, useFrame, sandboxed);
  let viewer;
  try {
    const context = tab.linkedBrowser.browsingContext;
    const bc = useFrame ? context.children[0] : context;
    const pinned = url == BAD_STS_CERT;
    const details = await SpecialPowers.spawn(
      bc,
      [new URL(url).hostname, errorCode, pinned, !pinned && !useFrame],
      async (host, code, hasPins, allowException) => {
        const doc = content.document;
        const card = doc.querySelector("net-error-card").wrappedJSObject;
        await card.getUpdateComplete();
        Assert.ok(
          doc.documentURI.startsWith("about:certerror"),
          "The failed certificate opens a certificate error page"
        );
        Assert.ok(!card.advancedContainer, "Details start collapsed");
        Assert.equal(
          JSON.parse(card.errorIntro.dataset.l10nArgs).hostname,
          host,
          "The warning identifies the failed host"
        );
        const advanced = card.advancedButton;
        advanced.scrollIntoView();
        EventUtils.synthesizeMouseAtCenter(advanced, {}, content);
        await card.getUpdateComplete();
        const panel = card.advancedContainer;
        Assert.ok(
          ContentTaskUtils.isVisible(panel),
          "Advanced details are visible"
        );
        const button = card.exceptionButton;
        if (allowException) {
          await ContentTaskUtils.waitForCondition(
            () =>
              button && ContentTaskUtils.isVisible(button) && !button.disabled,
            "Top-level overridable errors permit an exception"
          );
        } else {
          Assert.ok(
            !button || ContentTaskUtils.isHidden(button),
            "Pinned sites and frames cannot add exceptions"
          );
        }
        const link = await ContentTaskUtils.waitForCondition(() => {
          const error = card.errorCode;
          return error?.textContent.includes(code) && error;
        }, "The advanced panel identifies " + code);
        if (hasPins) {
          const domain = card.whyDangerous.querySelector("a");
          Assert.equal(
            domain?.href,
            "https://" + host.slice(host.indexOf(".") + 1) + "/",
            "The suggestion opens the certified parent domain over HTTPS"
          );
        }
        link.click();
        await card.getUpdateComplete();
        const diagnostic = card.certErrorText;
        await ContentTaskUtils.waitForCondition(
          () =>
            diagnostic.textContent && ContentTaskUtils.isVisible(diagnostic),
          "The error code reveals diagnostic information"
        );
        const text = diagnostic.textContent;
        const failure = doc.wrappedJSObject.getFailedCertSecurityInfo();
        const labels = await doc.l10n.formatValues([
          { id: "cert-error-details-hsts-label", args: { hasHSTS: "false" } },
          {
            id: "cert-error-details-key-pinning-label",
            args: { hasHPKP: String(hasPins) },
          },
        ]);
        Assert.ok(
          labels.every(label => label && text.includes(label)),
          "Diagnostics include the transport security and pinning state"
        );
        Assert.ok(
          failure.errorMessage && text.includes(failure.errorMessage),
          "Diagnostics include the connection error"
        );
        Assert.equal(failure.hasHSTS, false);
        Assert.equal(failure.hasHPKP, hasPins);
        const security = content.docShell.failedChannel.securityInfo;
        return {
          text,
          commonName: security.serverCert.commonName,
          chain: security.handshakeCertificates.map(cert =>
            cert.getBase64DERString()
          ),
        };
      }
    );
    Assert.ok(
      details.text.includes(new URL(url).href),
      "Diagnostics include the failed address"
    );
    Assert.ok(
      details.chain.length &&
        details.text.includes(getCertChainAsString(details.chain)),
      "Diagnostics include the failed handshake chain"
    );

    if (!sandboxed) {
      const opened = BrowserTestUtils.waitForNewTab(gBrowser, null, true);
      await SpecialPowers.spawn(bc, [], () => {
        const doc = content.document;
        const view =
          doc.querySelector("net-error-card").wrappedJSObject.viewCertificate;
        view.scrollIntoView();
        EventUtils.synthesizeMouseAtCenter(view, {}, content);
      });
      viewer = await opened;
      await checkCertificateViewer(viewer, details.chain, details.commonName);
    }
  } finally {
    if (viewer) {
      BrowserTestUtils.removeTab(viewer);
    }
    BrowserTestUtils.removeTab(tab);
  }
}

add_task(async function testExpertCertificateDetails() {
  const tab = await openErrorPage("https://nocert.example.com/");
  const browser = tab.linkedBrowser;
  try {
    await SpecialPowers.spawn(browser, [], async () => {
      const card =
        content.document.querySelector("net-error-card").wrappedJSObject;
      await card.getUpdateComplete();
      Assert.ok(!card.advancedContainer, "Details start collapsed");
    });
    await SpecialPowers.pushPrefEnv({
      set: [["browser.xul.error_pages.expert_bad_cert", true]],
    });
    try {
      const failed = BrowserTestUtils.waitForErrorPage(browser);
      browser.reload();
      await failed;
      await SpecialPowers.spawn(browser, [], async () => {
        const doc = content.document;
        Assert.ok(doc.documentURI.startsWith("about:certerror"));
        const card = doc.querySelector("net-error-card").wrappedJSObject;
        await card.getUpdateComplete();
        Assert.ok(
          ContentTaskUtils.isVisible(card.advancedContainer),
          "Expert mode opens details automatically"
        );
        Assert.ok(!card.advancedButton, "Expert mode needs no toggle");
        Assert.ok(
          ContentTaskUtils.isVisible(card.errorCode),
          "The diagnostic link is available immediately"
        );
      });
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_advancedDetails() {
  for (const useFrame of [false, true]) {
    await checkAdvancedDetails(
      BAD_CERT,
      "SEC_ERROR_EXPIRED_CERTIFICATE",
      useFrame
    );
    await checkAdvancedDetails(
      BAD_STS_CERT,
      "SSL_ERROR_BAD_CERT_DOMAIN",
      useFrame
    );
    await checkAdvancedDetails(
      UNKNOWN_ISSUER,
      "MOZILLA_PKIX_ERROR_SELF_SIGNED_CERT",
      useFrame
    );
  }
  await checkAdvancedDetails(
    BAD_CERT,
    "SEC_ERROR_EXPIRED_CERTIFICATE",
    true,
    true
  );
});

add_task(async function test_viewSourceException() {
  const url = "view-source:" + BAD_CERT;
  const overrides = Cc["@mozilla.org/security/certoverride;1"].getService(
    Ci.nsICertOverrideService
  );
  const tab = await openErrorPage(url);
  try {
    const browser = tab.linkedBrowser;
    try {
      const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
      await SpecialPowers.spawn(browser, [], async () => {
        const card =
          content.document.querySelector("net-error-card").wrappedJSObject;
        await card.getUpdateComplete();
        card.advancedButton.click();
        await card.getUpdateComplete();
        const button = card.exceptionButton;
        await ContentTaskUtils.waitForCondition(
          () =>
            button && ContentTaskUtils.isVisible(button) && !button.disabled,
          "The source view permits a certificate exception"
        );
        const error = card.errorCode;
        await ContentTaskUtils.waitForCondition(
          () => error.textContent.includes("SEC_ERROR_EXPIRED_CERTIFICATE"),
          "Source view identifies the expired certificate"
        );
        button.click();
      });
      await loaded;
      await SpecialPowers.spawn(browser, [], () => {
        Assert.ok(
          !content.document.documentURI.startsWith("about:certerror"),
          "Source loads after adding the exception"
        );
      });
    } finally {
      overrides.clearValidityOverride(new URL(BAD_CERT).hostname, -1, {});
    }
    const failed = BrowserTestUtils.waitForErrorPage(browser);
    BrowserCommands.reloadSkipCache();
    await failed;
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function testCertificateTransparency() {
  info(
    "Test that when certificate transparency is enforced, the right error page is shown."
  );
  // Enforce certificate transparency for certificates issued by our test root.
  // This is only possible in debug builds, hence skipping this test in
  // non-debug builds (see below).
  await SpecialPowers.pushPrefEnv({
    set: [
      ["security.pki.certificate_transparency.mode", 2],
      [
        "security.test.built_in_root_hash",
        "8D:9D:57:09:E5:7D:D5:C6:4B:BE:24:70:E9:E5:BF:FF:16:F6:F2:C2:49:4E:0F:B9:37:1C:DD:3A:0E:10:45:F4",
      ],
    ],
  });

  try {
    for (const useFrame of [false, true]) {
      const tab = useFrame
        ? await BrowserTestUtils.openNewForegroundTab(gBrowser, "about:blank")
        : await openErrorPage(GOOD_PAGE);
      try {
        if (useFrame) {
          await injectErrorPageFrame(tab, GOOD_PAGE, true);
        }
        const context = tab.linkedBrowser.browsingContext;
        await SpecialPowers.spawn(
          useFrame ? context.children[0] : context,
          [GOOD_PAGE],
          async url => {
            const card = await ContentTaskUtils.waitForCondition(
              () =>
                content.document.querySelector("net-error-card")
                  ?.wrappedJSObject
            );
            await card.getUpdateComplete();
            card.advancedButton.click();
            await card.getUpdateComplete();
            Assert.equal(
              JSON.parse(card.whyDangerous.dataset.l10nArgs).hostname,
              new URL(url).hostname,
              "The warning identifies the affected host"
            );
            Assert.ok(
              !card.exceptionButton,
              "Transparency violations cannot be overridden"
            );
            Assert.equal(
              JSON.parse(card.errorCode.dataset.l10nArgs).error,
              "MOZILLA_PKIX_ERROR_INSUFFICIENT_CERTIFICATE_TRANSPARENCY",
              "The panel identifies a certificate transparency failure"
            );
            card.errorCode.click();
            await card.getUpdateComplete();
            await ContentTaskUtils.waitForCondition(
              () =>
                card.certErrorText?.textContent.includes(url) &&
                ContentTaskUtils.isVisible(card.certErrorText),
              "The diagnostic shows the affected address"
            );
          }
        );
      } finally {
        BrowserTestUtils.removeTab(tab);
      }
    }
  } finally {
    await SpecialPowers.popPrefEnv();
  }

  // Certificate transparency can only be enforced for our test certificates in
  // debug builds.
}).skip(!AppConstants.DEBUG);
