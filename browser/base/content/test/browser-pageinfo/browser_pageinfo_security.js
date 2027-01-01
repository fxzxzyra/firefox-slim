ChromeUtils.defineESModuleGetters(this, {
  SiteDataTestUtils: "resource://testing-common/SiteDataTestUtils.sys.mjs",
});

const TEST_ORIGIN = "https://example.com";
const QWAC_1_ORIGIN = "https://1-qwac.example.com";
// eslint-disable-next-line sdl/no-insecure-url
const TEST_HTTP_ORIGIN = "http://example.com";
const TEST_SUB_ORIGIN = "https://test1.example.com";
const REMOVE_DIALOG_URL =
  "chrome://browser/content/preferences/dialogs/siteDataRemoveSelected.xhtml";
const TEST_ORIGIN_CERT_ERROR = "https://expired.example.com";

const TEST_PATH = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["security.qwacs.enabled", true],
      ["security.qwacs.enable_test_trust_anchors", true],
    ],
  });
});

// Test opening the correct certificate information when clicking "View Certificate".
add_task(async function test_ViewCertificate() {
  let tab1 = await BrowserTestUtils.openNewForegroundTab(gBrowser, TEST_ORIGIN);
  let tab2 = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    TEST_SUB_ORIGIN
  );

  let pageInfo = BrowserCommands.pageInfo(TEST_SUB_ORIGIN, "securityTab");
  await BrowserTestUtils.waitForEvent(pageInfo, "load");
  let pageInfoDoc = pageInfo.document;
  let securityTab = pageInfoDoc.getElementById("securityTab");
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isVisible(securityTab),
    "Security tab should be visible."
  );

  async function openAboutCertificate(newWindow = false) {
    let loadedBrowser = newWindow
      ? BrowserTestUtils.waitForNewWindow({ waitForAnyURLLoaded: true }).then(
          w => w.gBrowser.selectedBrowser
        )
      : BrowserTestUtils.waitForNewTab(gBrowser, null, true).then(
          t => t.linkedBrowser
        );
    let viewCertButton = pageInfoDoc.getElementById("security-view-cert");
    await TestUtils.waitForCondition(
      () => BrowserTestUtils.isVisible(viewCertButton),
      "view cert button should be visible."
    );
    let viewQWACButton = pageInfoDoc.getElementById("security-view-qwac");
    ok(
      !BrowserTestUtils.isVisible(viewQWACButton),
      "view QWAC button should not be visible."
    );
    viewCertButton.click();
    let browser = await loadedBrowser;

    await SpecialPowers.spawn(browser, [], async function () {
      let certificateSection = await ContentTaskUtils.waitForCondition(() => {
        return content.document.querySelector("certificate-section");
      }, "Certificate section found");

      let commonName = certificateSection.shadowRoot
        .querySelector(".subject-name")
        .shadowRoot.querySelector(".common-name")
        .shadowRoot.querySelector(".info").textContent;
      is(commonName, "example.com", "Should have the same common name.");
    });

    if (newWindow) {
      await BrowserTestUtils.closeWindow(browser.documentGlobal);
    } else {
      browser.documentGlobal.gBrowser.removeCurrentTab(); // closes about:certificate
    }
  }

  await openAboutCertificate();

  gBrowser.selectedTab = tab1;

  await openAboutCertificate();

  // Now try opening the cert as if we have no open windows.
  BrowserWindowTracker.untrackForTestsOnly(window);
  await openAboutCertificate(true /* use a window */);
  BrowserWindowTracker.track(window);

  pageInfo.close();
  BrowserTestUtils.removeTab(tab1);
  BrowserTestUtils.removeTab(tab2);
});

// Test opening the correct certificate information when clicking "View Qualified Certificate".
add_task(async function test_ViewQWAC() {
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    QWAC_1_ORIGIN
  );
  let pageInfo = BrowserCommands.pageInfo(QWAC_1_ORIGIN, "securityTab");
  await BrowserTestUtils.waitForEvent(pageInfo, "load");
  let pageInfoDoc = pageInfo.document;
  let securityTab = pageInfoDoc.getElementById("securityTab");
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isVisible(securityTab),
    "Security tab should be visible."
  );

  async function openAboutCertificate() {
    let tabPromise = BrowserTestUtils.waitForNewTab(gBrowser, null, true);
    let viewQWACButton = pageInfoDoc.getElementById("security-view-qwac");
    await TestUtils.waitForCondition(
      () => BrowserTestUtils.isVisible(viewQWACButton),
      "view QWAC button should be visible."
    );
    viewQWACButton.click();
    let aboutCertificateTab = await tabPromise;

    await SpecialPowers.spawn(
      aboutCertificateTab.linkedBrowser,
      [],
      async function () {
        let certificateSection = await ContentTaskUtils.waitForCondition(() => {
          return content.document.querySelector("certificate-section");
        }, "Certificate section found");

        let commonName = certificateSection.shadowRoot
          .querySelector(".subject-name")
          .shadowRoot.querySelector(".common-name")
          .shadowRoot.querySelector(".info").textContent;
        is(commonName, "1-QWAC", "Should have the same common name.");
      }
    );

    BrowserTestUtils.removeTab(aboutCertificateTab);
  }

  await openAboutCertificate();

  pageInfo.close();
  BrowserTestUtils.removeTab(tab);
});

async function checkIdentity(url, hasValidCert) {
  const browser = gBrowser.selectedBrowser;
  const pageInfo = BrowserCommands.pageInfo(url, "securityTab");
  try {
    await BrowserTestUtils.waitForEvent(pageInfo, "load");
    const doc = pageInfo.document;
    const domain = doc.getElementById("security-identity-domain-value");
    await TestUtils.waitForCondition(
      () => domain.value,
      "Waiting for page identity"
    );
    is(
      domain.value,
      browser.currentURI.displayHost,
      "Identity belongs to the loaded host"
    );
    ok(
      BrowserTestUtils.isVisible(doc.getElementById("securityTab")),
      "Security tab is visible"
    );
    const validity = doc.getElementById("security-identity-validity-row");
    is(
      !validity.hidden,
      hasValidCert,
      "Only a valid certificate supplies an expiry date"
    );
    const verifier = doc.getElementById("security-identity-verifier-value");
    if (hasValidCert) {
      is(
        verifier.value,
        "Mozilla Testing",
        "The issuer matches the test certificate"
      );
      ok(
        doc.getElementById("security-identity-validity-value").value,
        "The expiration date is populated"
      );
    } else {
      isnot(verifier.value, "Mozilla Testing", "No trusted issuer is shown");
    }
  } finally {
    pageInfo.close();
  }
}

add_task(async function test_image() {
  const url = TEST_PATH + "moz.png";
  await BrowserTestUtils.withNewTab(url, () => checkIdentity(url, true));
});

add_task(async function test_CertificateError() {
  let browser;
  let pageLoaded;
  await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    () => {
      gBrowser.selectedTab = BrowserTestUtils.addTab(
        gBrowser,
        TEST_ORIGIN_CERT_ERROR
      );
      browser = gBrowser.selectedBrowser;
      pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
    },
    false
  );

  await pageLoaded;

  try {
    await checkIdentity(TEST_ORIGIN_CERT_ERROR, false);
  } finally {
    BrowserTestUtils.removeTab(gBrowser.getTabForBrowser(browser));
  }
});

add_task(async function test_SecurityHTTP() {
  await BrowserTestUtils.withNewTab(TEST_HTTP_ORIGIN, () =>
    checkIdentity(TEST_HTTP_ORIGIN, false)
  );
});

add_task(async function test_ValidCert() {
  await BrowserTestUtils.withNewTab(TEST_ORIGIN, () =>
    checkIdentity(TEST_ORIGIN, true)
  );
});

async function clearPageInfoSiteData() {
  const pageInfo = BrowserCommands.pageInfo(TEST_ORIGIN, "securityTab");
  try {
    await BrowserTestUtils.waitForEvent(pageInfo, "load");
    const button = pageInfo.document.getElementById("security-clear-sitedata");
    await TestUtils.waitForCondition(
      () => !button.disabled,
      "Site data can be cleared"
    );
    const confirmed = BrowserTestUtils.promiseAlertDialogOpen(
      "accept",
      REMOVE_DIALOG_URL
    );
    button.click();
    await confirmed;
    await TestUtils.waitForCondition(
      () => button.disabled,
      "Clearing is disabled once no site data remains"
    );
  } finally {
    pageInfo.close();
  }
}

// Test displaying and removing quota managed data.
add_task(async function test_SiteData() {
  await SiteDataTestUtils.addToIndexedDB(TEST_ORIGIN);
  await BrowserTestUtils.withNewTab(TEST_ORIGIN, async function () {
    Assert.greater(await SiteDataTestUtils.getQuotaUsage(TEST_ORIGIN), 0);
    await clearPageInfoSiteData();
    Assert.equal(await SiteDataTestUtils.getQuotaUsage(TEST_ORIGIN), 0);
  });
});

// Test displaying and removing cookies.
add_task(async function test_Cookies() {
  SiteDataTestUtils.addToCookies({
    origin: TEST_ORIGIN,
    name: "test1",
    value: "1",
  });
  SiteDataTestUtils.addToCookies({
    origin: TEST_ORIGIN,
    name: "test2",
    value: "2",
  });
  SiteDataTestUtils.addToCookies({
    origin: TEST_SUB_ORIGIN,
    name: "test1",
    value: "1",
  });

  await BrowserTestUtils.withNewTab(TEST_ORIGIN, async function () {
    const countCookies = origin =>
      Services.cookies.getCookiesFromHost(Services.io.newURI(origin).host, {})
        .length;
    Assert.greater(countCookies(TEST_ORIGIN), 0);
    Assert.greater(countCookies(TEST_SUB_ORIGIN), 0);
    await clearPageInfoSiteData();
    Assert.equal(
      countCookies(TEST_ORIGIN),
      0,
      "Base domain cookies are cleared"
    );
    Assert.equal(
      countCookies(TEST_SUB_ORIGIN),
      0,
      "Subdomain cookies are cleared"
    );
  });
});

// Clean up in case we missed anything...
add_task(async function cleanup() {
  await SiteDataTestUtils.clear();
});
