/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

const ICONS = {
  active: "chrome://browser/skin/trust-icon-active.svg",
  insecure: "chrome://browser/skin/trust-icon-insecure.svg",
  warning: "chrome://browser/skin/trust-icon-warning.svg",
  secure: "chrome://global/skin/icons/security.svg",
  secureCustomRoot: "chrome://global/skin/icons/security-custom-root.svg",
  broken: "chrome://global/skin/icons/security-broken.svg",
  failure: "chrome://global/skin/icons/info.svg",
};

const TESTS = [
  {
    url: "about:about",
    icon: ICONS.active,
    connectionIcon: ICONS.secure,
  },
  {
    url: "https://example.com",
    canToggle: true,
    icon: ICONS.active,
    // TODO(bug 2019135): this should be ICONS.secure (when TLS key logging is
    // not enabled)
    connectionIcon: ICONS.secureCustomRoot,
  },
  {
    // eslint-disable-next-line sdl/no-insecure-url
    url: "http://example.com",
    canToggle: true,
    icon: ICONS.insecure,
    connectionIcon: ICONS.broken,
    unencrypted: true,
  },
  {
    url: "https://self-signed.example.com",
    icon: ICONS.insecure,
    connectionIcon: ICONS.broken,
    isErrorPage: true,
  },
  {
    url: "about:neterror",
    icon: ICONS.warning,
    connectionIcon: ICONS.failure,
  },
];

let fetchIconUrl = (doc, id) => {
  let icon = doc.defaultView.getComputedStyle(
    doc.getElementById(id)
  ).listStyleImage;
  return icon.match(/url\("([^"]+)"\)/)?.[1] ?? null;
};

add_task(async function () {
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      web_accessible_resources: ["test_page.html"],
    },
    files: {
      "test_page.html": `<!doctype html><title>title</title>`,
    },
  });

  await extension.startup();

  TESTS.push({
    url: `moz-extension://${extension.uuid}/test_page.html`,
    canToggle: true,
    icon: ICONS.active,
    connectionIcon: ICONS.secure,
  });

  for (let testData of TESTS) {
    await runTestCase(testData, true);
    await runTestCase(testData, false);
  }

  await extension.unload();
});

async function runTestCase(testData, withTLSKeyLogging) {
  info(
    `Testing state of for ${testData.url} (${withTLSKeyLogging ? "with" : "without"} TLS key logging environment variable)`
  );

  if (withTLSKeyLogging) {
    // Setting the environment variable at this point should not actually
    // enable TLS key logging, because NSS has already been initialized. This
    // just makes the front-end think it has.
    Services.env.set("SSLKEYLOGFILE", "nonexistent");
  }

  let pageLoaded;
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    () => {
      gBrowser.selectedTab = BrowserTestUtils.addTab(gBrowser, testData.url);
      let browser = gBrowser.selectedBrowser;
      if (testData.isErrorPage) {
        pageLoaded = BrowserTestUtils.waitForErrorPage(browser);
      } else {
        pageLoaded = BrowserTestUtils.browserLoaded(browser);
      }
    },
    false
  );
  await pageLoaded;

  // Secure web pages briefly show the neutral "scanning" shield before
  // resolving, so wait for the expected icon rather than reading it eagerly.
  await TestUtils.waitForCondition(
    () => fetchIconUrl(tab.ownerDocument, "trust-icon") === testData.icon,
    `Trustpanel urlbar icon is correct for ${testData.url}`
  );

  await UrlbarTestUtils.openTrustPanel(window);
  Assert.equal(
    fetchIconUrl(tab.ownerDocument, "trustpanel-connection-icon"),
    testData.connectionIcon,
    `Trustpanel connection icon is correct for ${testData.url}`
  );

  Assert.equal(
    BrowserTestUtils.isVisible(
      document.getElementById("trustpanel-insecure-section")
    ),
    !!testData.unencrypted,
    "Only unencrypted connections show the HTTP warning"
  );
  assertToggleAvailability(testData.url, !!testData.canToggle);
  await UrlbarTestUtils.closeTrustPanel(window);

  BrowserTestUtils.removeTab(tab);

  if (withTLSKeyLogging) {
    Services.env.set("SSLKEYLOGFILE", "");
  }
}

function assertToggleAvailability(url, canToggle) {
  Assert.equal(
    document.getElementById("trustpanel-toggle").disabled,
    !canToggle,
    `Tracking protection availability for ${url}`
  );
}

add_task(async function testTrackingProtectionAvailability() {
  await SpecialPowers.pushPrefEnv({
    set: [["network.proxy.allow_hijacking_localhost", true]],
  });
  const file = getChromeDir(getResolvedURI(gTestPath));
  file.append("sandboxed.html");
  file.normalize();
  const cases = [
    ["chrome://global/content/mozilla.html", false],
    ["about:robots", false],
    ["about:preferences", false],
    [Services.io.newFileURI(file).spec, false],
    ["data:text/html,<div>", false],
    ["view-source:http://example.com/", false],
    ["view-source:https://example.com/", false],
    ["http://127.0.0.1/", true],
    [
      "https://example.com/browser/browser/components/urlbar/tests/browser-trustPanel/sandboxed.html",
      true,
    ],
  ];
  for (const [url, canToggle] of cases) {
    await BrowserTestUtils.withNewTab(url, async () => {
      await UrlbarTestUtils.openTrustPanel(window);
      try {
        assertToggleAvailability(url, canToggle);
      } finally {
        await UrlbarTestUtils.closeTrustPanel(window);
      }
    });
  }
});
