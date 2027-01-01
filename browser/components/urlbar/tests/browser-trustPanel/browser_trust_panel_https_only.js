/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

const HTTPS_ONLY_PERMISSION = "https-only-load-insecure";
const WEBSITE = scheme => `${scheme}://example.com`;

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["test.wait300msAfterTabSwitch", true]],
  });
});

add_task(async function test_https_upgrades() {
  for (const httpsOnly of [true, false]) {
    await SpecialPowers.pushPrefEnv({
      set: [
        ["dom.security.https_only_mode", httpsOnly],
        ["dom.security.https_first", !httpsOnly],
      ],
    });
    try {
      await runTests();
      await runTests("view-source");
    } finally {
      setPermission(WEBSITE("http"), 0);
      await SpecialPowers.popPrefEnv();
    }
  }
});

async function runTests(outerScheme = "") {
  const outerSchemePrefix = outerScheme ? outerScheme + ":" : "";
  info("Testing HTTPS upgrades for " + (outerScheme || "regular pages"));

  // Site is already HTTPS, so the UI should not be visible.
  await runTest({
    name: "No HTTPS-Only UI",
    initialScheme: outerSchemePrefix + "https",
    initialPermission: 0,
    isUiVisible: false,
  });

  // Site gets upgraded to HTTPS, so the UI should be visible.
  // Adding a HTTPS-Only exemption through the menulist should reload the page and
  // set the permission accordingly.
  await runTest({
    name: "Add HTTPS-Only exemption",
    initialScheme: outerSchemePrefix + "http",
    initialPermission: 0,
    isUiVisible: true,
    selectPermission: 1,
    expectReload: true,
    finalScheme: "https",
  });

  // HTTPS-Only Mode is disabled for this site, so the UI should be visible.
  // Switching HTTPS-Only exemption modes through the menulist should not reload the page
  // but set the permission accordingly.
  await runTest({
    name: "Switch between HTTPS-Only exemption modes",
    initialScheme: outerSchemePrefix + "http",
    initialPermission: 1,
    isUiVisible: true,
    selectPermission: 2,
    expectReload: false,
    finalScheme: "http",
  });

  // HTTPS-Only Mode is disabled for this site, so the UI should be visible.
  // Disabling HTTPS-Only exemptions through the menulist should reload and upgrade the
  // page and set the permission accordingly.
  await runTest({
    name: "Remove HTTPS-Only exemption again",
    initialScheme: outerSchemePrefix + "http",
    initialPermission: 2,
    isUiVisible: true,
    selectPermission: 0,
    expectReload: true,
    finalScheme: "https",
  });
}

async function runTest(options) {
  // Set the initial permission
  setPermission(WEBSITE("http"), options.initialPermission);

  await BrowserTestUtils.withNewTab(
    WEBSITE(options.initialScheme),
    async function (browser) {
      const name = options.name + " | ";

      await UrlbarTestUtils.openTrustPanel(window);
      await UrlbarTestUtils.openTrustPanelSubview(
        window,
        "trustpanel-securityInformationView"
      );
      const httpsOnlyUI = document.getElementById(
        "trustpanel-popup-security-httpsonlymode"
      );
      is(
        BrowserTestUtils.isVisible(httpsOnlyUI),
        options.isUiVisible,
        name + "HTTPS upgrade control visibility"
      );
      if (!options.isUiVisible) {
        return;
      }

      // Check if the value of the menulist matches the initial permission
      const httpsOnlyMenulist = document.getElementById(
        "trustpanel-popup-security-httpsonlymode-menulist"
      );
      is(
        parseInt(httpsOnlyMenulist.value, 10),
        options.initialPermission,
        name + "Menulist value should match expected permission value."
      );

      // Select another HTTPS-Only state and potentially wait for the page to reload
      const previousWindow = browser.browsingContext.currentWindowGlobal;
      const loaded = options.expectReload
        ? BrowserTestUtils.browserLoaded(browser)
        : null;
      httpsOnlyMenulist.getItemAtIndex(options.selectPermission).doCommand();
      if (loaded) {
        await loaded;
      } else {
        await UrlbarTestUtils.closeTrustPanel(window);
        is(
          browser.browsingContext.currentWindowGlobal,
          previousWindow,
          name + "Switching exception scope keeps the document"
        );
      }

      let uri = browser.currentURI;
      if (options.initialScheme.startsWith("view-source:")) {
        is(uri.scheme, "view-source", name + "The source view stays open");
        uri = uri.QueryInterface(Ci.nsINestedURI).innermostURI;
      }
      is(uri.scheme, options.finalScheme, name + "Expected transport scheme");

      // Check if the permission was successfully changed
      is(
        getPermission(WEBSITE("http")),
        options.selectPermission,
        name + "Set permission should match the one selected from the menulist."
      );
    }
  );
}

function setPermission(url, newValue) {
  let uri = Services.io.newURI(url);
  let principal = Services.scriptSecurityManager.createContentPrincipal(
    uri,
    {}
  );
  if (newValue === 0) {
    Services.perms.removeFromPrincipal(principal, HTTPS_ONLY_PERMISSION);
  } else if (newValue === 1) {
    Services.perms.addFromPrincipal(
      principal,
      HTTPS_ONLY_PERMISSION,
      Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW,
      Ci.nsIPermissionManager.EXPIRE_NEVER
    );
  } else {
    Services.perms.addFromPrincipal(
      principal,
      HTTPS_ONLY_PERMISSION,
      Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW_SESSION,
      Ci.nsIPermissionManager.EXPIRE_SESSION
    );
  }
}

function getPermission(url) {
  let uri = Services.io.newURI(url);
  let principal = Services.scriptSecurityManager.createContentPrincipal(
    uri,
    {}
  );
  const state = Services.perms.testPermissionFromPrincipal(
    principal,
    HTTPS_ONLY_PERMISSION
  );
  switch (state) {
    case Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW_SESSION:
      return 2; // Off temporarily
    case Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW:
      return 1; // Off
    default:
      return 0; // On
  }
}
