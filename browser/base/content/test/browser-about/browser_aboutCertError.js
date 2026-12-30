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

// Security CertError Felt Privacy set to false & true
// checked in one checkReturnToAboutHome to avoid duplicating code
add_task(async function checkReturnToAboutHome() {
  info(
    "Loading a bad cert page directly and making sure 'return to previous page' goes to about:home"
  );
  for (let toggleFeltPrivacy of [
    setSecurityCertErrorsFeltPrivacyToFalse,
    setSecurityCertErrorsFeltPrivacyToTrue,
  ]) {
    await toggleFeltPrivacy();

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

      if (Services.prefs.getBoolPref("security.certerrors.felt-privacy-v1")) {
        info("Felt Privacy enabled - using net-error-card");

        await SpecialPowers.spawn(bc, [useFrame], async function (subFrame) {
          const netErrorCard = await ContentTaskUtils.waitForCondition(
            () =>
              content.document.querySelector("net-error-card")?.wrappedJSObject,
            "Waiting for net-error-card"
          );
          await netErrorCard.getUpdateComplete();
          const returnButton = netErrorCard.returnButton;

          if (!subFrame) {
            if (!Services.focus.focusedElement == returnButton) {
              await ContentTaskUtils.waitForEvent(returnButton, "focus");
            }
            Assert.ok(true, "returnButton has focus");
          }
          // Note that going back to about:newtab might cause a process flip, if
          // the browser is configured to run about:newtab in its own special
          // content process.
          returnButton.scrollIntoView(true);
          EventUtils.synthesizeMouseAtCenter(returnButton, {}, content);
        });
      } else {
        info("Felt Privacy disabled - using aboutNetError");
        await SpecialPowers.spawn(bc, [useFrame], async function (subFrame) {
          let returnButton = content.document.getElementById("returnButton");
          if (!subFrame) {
            if (!Services.focus.focusedElement == returnButton) {
              await ContentTaskUtils.waitForEvent(returnButton, "focus");
            }
            Assert.ok(true, "returnButton has focus");
          }
          // Note that going back to about:newtab might cause a process flip, if
          // the browser is configured to run about:newtab in its own special
          // content process.
          returnButton.click();
        });
      }

      await locationChangePromise;

      is(browser.webNavigation.canGoBack, true, "webNavigation.canGoBack");
      is(
        browser.webNavigation.canGoForward,
        false,
        "!webNavigation.canGoForward"
      );
      is(gBrowser.currentURI.spec, "about:home", "Went back");

      BrowserTestUtils.removeTab(gBrowser.selectedTab);
    }
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function checkReturnToPreviousPage() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    try {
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
            [useCard],
            async cardEnabled => {
              const doc = content.document;
              if (cardEnabled) {
                const card =
                  doc.querySelector("net-error-card").wrappedJSObject;
                await card.getUpdateComplete();
                card.returnButton.click();
              } else {
                doc.getElementById("returnButton").click();
              }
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
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});

// Works for both Security CertError Felt Privacy set to true and false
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
  useCard,
  useFrame,
  sandboxed = false
) {
  info(
    `Checking ${url} (card=${useCard}, frame=${useFrame}, sandboxed=${sandboxed})`
  );
  const tab = await openErrorPage(url, useFrame, sandboxed);
  let viewer;
  try {
    const context = tab.linkedBrowser.browsingContext;
    const bc = useFrame ? context.children[0] : context;
    const pinned = url == BAD_STS_CERT;
    const details = await SpecialPowers.spawn(
      bc,
      [useCard, new URL(url).hostname, errorCode, pinned, !pinned && !useFrame],
      async (cardEnabled, host, code, hasPins, allowException) => {
        const doc = content.document;
        const card = cardEnabled
          ? doc.querySelector("net-error-card").wrappedJSObject
          : null;
        if (card) {
          await card.getUpdateComplete();
          Assert.ok(!card.advancedContainer, "Details start collapsed");
        } else {
          Assert.ok(doc.getElementById("badCertAdvancedPanel").hidden);
          if (code == "MOZILLA_PKIX_ERROR_SELF_SIGNED_CERT") {
            Assert.ok(
              doc
                .getElementById("learnMoreLink")
                .href.endsWith("security-error")
            );
          }
        }
        if (card || code == "SEC_ERROR_EXPIRED_CERTIFICATE") {
          const intro = card
            ? card.errorIntro
            : doc.getElementById("errorShortDesc");
          Assert.equal(
            JSON.parse(intro.dataset.l10nArgs).hostname,
            host,
            "The warning identifies the failed host"
          );
        }
        const advanced = card
          ? card.advancedButton
          : doc.getElementById("advancedButton");
        advanced.scrollIntoView();
        EventUtils.synthesizeMouseAtCenter(advanced, {}, content);
        if (card) {
          await card.getUpdateComplete();
        }
        const panel = card
          ? card.advancedContainer
          : doc.getElementById("badCertAdvancedPanel");
        Assert.ok(
          ContentTaskUtils.isVisible(panel),
          "Advanced details are visible"
        );
        const button = card
          ? card.exceptionButton
          : doc.getElementById("exceptionDialogButton");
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
          const error = card ? card.errorCode : doc.getElementById("errorCode");
          return error?.textContent.includes(code) && error;
        }, "The advanced panel identifies " + code);
        if (hasPins && !card) {
          const domain = doc.getElementById("cert_domain_link");
          Assert.equal(domain.localName, "a");
          Assert.equal(domain.textContent, host.slice(host.indexOf(".") + 1));
        }
        link.click();
        if (card) {
          await card.getUpdateComplete();
        }
        const diagnostic = card
          ? card.certErrorText
          : doc.getElementById("certificateErrorText");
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
      details.text.includes(url),
      "Diagnostics include the failed address"
    );
    Assert.ok(
      details.chain.length &&
        details.text.includes(getCertChainAsString(details.chain)),
      "Diagnostics include the failed handshake chain"
    );

    // Bug 1573502 prevents opening the legacy viewer in a frame.
    if (!sandboxed && (useCard || (!useFrame && url == UNKNOWN_ISSUER))) {
      const opened = BrowserTestUtils.waitForNewTab(gBrowser, null, true);
      await SpecialPowers.spawn(bc, [useCard], cardEnabled => {
        const doc = content.document;
        const view = cardEnabled
          ? doc.querySelector("net-error-card").wrappedJSObject.viewCertificate
          : doc.getElementById("viewCertificate");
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

add_task(async function test_advancedDetails() {
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    try {
      for (const useFrame of [false, true]) {
        await checkAdvancedDetails(
          BAD_CERT,
          "SEC_ERROR_EXPIRED_CERTIFICATE",
          useCard,
          useFrame
        );
        await checkAdvancedDetails(
          BAD_STS_CERT,
          "SSL_ERROR_BAD_CERT_DOMAIN",
          useCard,
          useFrame
        );
        await checkAdvancedDetails(
          UNKNOWN_ISSUER,
          "MOZILLA_PKIX_ERROR_SELF_SIGNED_CERT",
          useCard,
          useFrame
        );
      }
      await checkAdvancedDetails(
        BAD_CERT,
        "SEC_ERROR_EXPIRED_CERTIFICATE",
        useCard,
        true,
        true
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  }
});

add_task(async function test_viewSourceException() {
  const url = "view-source:" + BAD_CERT;
  const overrides = Cc["@mozilla.org/security/certoverride;1"].getService(
    Ci.nsICertOverrideService
  );
  for (const useCard of [false, true]) {
    await SpecialPowers.pushPrefEnv({
      set: [["security.certerrors.felt-privacy-v1", useCard]],
    });
    let tab;
    try {
      tab = await openErrorPage(url);
      const browser = tab.linkedBrowser;
      try {
        const loaded = BrowserTestUtils.browserLoaded(browser, false, url);
        await SpecialPowers.spawn(browser, [useCard], async cardEnabled => {
          const doc = content.document;
          const card = cardEnabled
            ? doc.querySelector("net-error-card").wrappedJSObject
            : null;
          if (card) {
            await card.getUpdateComplete();
          }
          const advanced = card
            ? card.advancedButton
            : doc.getElementById("advancedButton");
          advanced.click();
          if (card) {
            await card.getUpdateComplete();
          }
          const button = card
            ? card.exceptionButton
            : doc.getElementById("exceptionDialogButton");
          await ContentTaskUtils.waitForCondition(
            () =>
              button && ContentTaskUtils.isVisible(button) && !button.disabled,
            "The source view permits a certificate exception"
          );
          const error = card ? card.errorCode : doc.getElementById("errorCode");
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
      if (tab) {
        BrowserTestUtils.removeTab(tab);
      }
      await SpecialPowers.popPrefEnv();
    }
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

  for (let useFrame of [false, true]) {
    let tab;
    let browser;
    if (useFrame) {
      tab = await BrowserTestUtils.openNewForegroundTab(
        gBrowser,
        "about:blank"
      );
      browser = tab.linkedBrowser;

      // injectErrorPageFrame is a helper from head.js for this purpose
      await injectErrorPageFrame(tab, GOOD_PAGE, useFrame);
    } else {
      tab = await openErrorPage(GOOD_PAGE, useFrame);
      browser = tab.linkedBrowser;
    }

    let bc = browser.browsingContext;
    if (useFrame) {
      bc = bc.children[0];
    }

    let message = await SpecialPowers.spawn(bc, [], async function () {
      const doc = content.document;
      const shortDesc = doc.getElementById("errorShortDesc");
      const sdArgs = JSON.parse(shortDesc.dataset.l10nArgs);
      Assert.equal(
        sdArgs.hostname,
        "example.com",
        "Should list hostname in error message."
      );
      const advancedButton = doc.getElementById("advancedButton");
      advancedButton.scrollIntoView(true);
      EventUtils.synthesizeMouseAtCenter(advancedButton, {}, content);

      // Wait until fluent sets the errorCode inner text.
      let errorCode;
      await ContentTaskUtils.waitForCondition(() => {
        errorCode = doc.getElementById("errorCode");
        return errorCode && errorCode.textContent != "";
      }, "error code has been set inside the advanced button panel");

      return {
        textContent: errorCode.textContent,
        tagName: errorCode.tagName.toLowerCase(),
      };
    });

    Assert.equal(
      message.textContent,
      "MOZILLA_PKIX_ERROR_INSUFFICIENT_CERTIFICATE_TRANSPARENCY",
      "Correct error message found"
    );
    Assert.equal(message.tagName, "a", "Error message is a link");

    message = await SpecialPowers.spawn(bc, [], async function () {
      const doc = content.document;
      const errorCode = doc.getElementById("errorCode");
      errorCode.scrollIntoView(true);
      EventUtils.synthesizeMouseAtCenter(errorCode, {}, content);
      const text = doc.getElementById("certificateErrorText");
      return {
        text: text.textContent,
      };
    });
    Assert.ok(message.text.includes(GOOD_PAGE), "Correct URL found");

    BrowserTestUtils.removeTab(gBrowser.selectedTab);
    BrowserTestUtils.removeTab(tab);
  }

  await SpecialPowers.popPrefEnv();

  // Certificate transparency can only be enforced for our test certificates in
  // debug builds.
}).skip(!AppConstants.DEBUG);

add_task(async function testCertificateTransparency_feltPrivacyTrue() {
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
      ["security.certerrors.felt-privacy-v1", true],
    ],
  });

  for (let useFrame of [false, true]) {
    const tab = await openErrorPage(GOOD_PAGE, useFrame);
    const browser = tab.linkedBrowser;

    let bc = browser.browsingContext;
    if (useFrame) {
      bc = bc.children[0];
    }

    const message = await SpecialPowers.spawn(bc, [], async function () {
      const doc = content.document;

      const netErrorCard = await ContentTaskUtils.waitForCondition(
        () => doc.querySelector("net-error-card")?.wrappedJSObject,
        "Waiting for net-error-card"
      );
      await netErrorCard.getUpdateComplete();

      netErrorCard.advancedButton.scrollIntoView();
      EventUtils.synthesizeMouseAtCenter(
        netErrorCard.advancedButton,
        {},
        content
      );

      await ContentTaskUtils.waitForCondition(() => {
        return (
          netErrorCard.whyDangerous &&
          netErrorCard.whyDangerous.textContent != ""
        );
      }, "Waiting for why dangerous text");
      const args = JSON.parse(netErrorCard.whyDangerous.dataset.l10nArgs);
      Assert.strictEqual(
        args.hostname,
        "example.com",
        "Should list hostname in error message."
      );

      // Wait until fluent sets the errorCode inner text.
      await ContentTaskUtils.waitForCondition(() => {
        return (
          netErrorCard.errorCode && netErrorCard.errorCode.textContent != ""
        );
      }, "error code has been set inside the advanced button panel");

      netErrorCard.errorCode.scrollIntoView();
      EventUtils.synthesizeMouseAtCenter(netErrorCard.errorCode, {}, content);
      await ContentTaskUtils.waitForCondition(() => {
        return (
          netErrorCard.certErrorText &&
          netErrorCard.certErrorText.textContent != ""
        );
      }, "Certificate Error is showing");

      return {
        certText: netErrorCard.certErrorText.textContent,
        errorCode: netErrorCard.errorCode.textContent,
        tagName: netErrorCard.errorCode.tagName.toLowerCase(),
      };
    });

    Assert.ok(
      message.errorCode.includes(
        "MOZILLA_PKIX_ERROR_INSUFFICIENT_CERTIFICATE_TRANSPARENCY"
      ),
      "Correct error message found"
    );
    Assert.strictEqual(message.tagName, "a", "Error message is a link");
    Assert.ok(message.certText.includes(GOOD_PAGE), "Correct URL found");

    BrowserTestUtils.removeTab(gBrowser.selectedTab);
  }

  await SpecialPowers.popPrefEnv();

  // Certificate transparency can only be enforced for our test certificates in
  // debug builds.
}).skip(!AppConstants.DEBUG);
