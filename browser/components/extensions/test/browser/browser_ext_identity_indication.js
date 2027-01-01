"use strict";

function confirmDefaults() {
  if (gURLBar.searchButton) {
    is(
      getComputedStyle(document.getElementById("identity-box")).display,
      "none",
      "Identity box should be hidden"
    );
  } else {
    is(
      getComputedStyle(document.getElementById("identity-icon")).listStyleImage,
      'url("chrome://global/skin/icons/search-glass.svg")',
      "Identity icon should be the search icon"
    );
  }

  let label = document.getElementById("identity-icon-label");
  ok(
    BrowserTestUtils.isHidden(label),
    "No label should be used before the extension is started"
  );
}

async function waitForIdentityBoxMutation({ expectExtensionIcon }) {
  const el = document.getElementById("identity-box");
  await BrowserTestUtils.waitForMutationCondition(
    el,
    {
      attributeFilter: ["class"],
    },
    () => el.classList.contains("extensionPage") == expectExtensionIcon
  );
}

function confirmExtensionPage() {
  let identityIconEl = document.getElementById("identity-icon");

  ok(
    BrowserTestUtils.isVisible(identityIconEl),
    "The extension icon is visible"
  );
  ok(
    BrowserTestUtils.isHidden(document.getElementById("trust-icon-container")),
    "The extension has a single site identity button"
  );
  ok(
    identityIconEl.tooltipText.includes("Test Extension"),
    "The tooltip identifies the extension"
  );
  let label = document.getElementById("identity-icon-label");
  ok(
    BrowserTestUtils.isVisible(label) && label.value.includes("Test Extension"),
    "The label shows the extension name"
  );
}

add_task(async function testIdentityIndication() {
  let extension = ExtensionTestUtils.loadExtension({
    background() {
      browser.test.sendMessage("url", browser.runtime.getURL("icon.png"));
    },
    manifest: {
      name: "Test Extension",
    },
    files: {
      "icon.png": "",
    },
  });

  await extension.startup();

  confirmDefaults();

  let url = await extension.awaitMessage("url");

  const promiseIdentityBoxExtension = waitForIdentityBoxMutation({
    expectExtensionIcon: true,
  });
  await BrowserTestUtils.withNewTab({ gBrowser, url }, async function () {
    await promiseIdentityBoxExtension;
    confirmExtensionPage();
  });

  const promiseIdentityBoxDefault = waitForIdentityBoxMutation({
    expectExtensionIcon: false,
  });
  await extension.unload();
  await promiseIdentityBoxDefault;

  confirmDefaults();
});

add_task(async function testIdentityIndicationNewTab() {
  let extension = ExtensionTestUtils.loadExtension({
    background() {
      browser.test.sendMessage("url", browser.runtime.getURL("newtab.html"));
    },
    manifest: {
      name: "Test Extension",
      browser_specific_settings: {
        gecko: {
          id: "@newtab",
        },
      },
      chrome_url_overrides: {
        newtab: "newtab.html",
      },
    },
    files: {
      "newtab.html": "<h1>New tab!</h1>",
    },
    useAddonManager: "temporary",
  });

  await extension.startup();

  confirmDefaults();

  let url = await extension.awaitMessage("url");
  const promiseIdentityBoxExtension = waitForIdentityBoxMutation({
    expectExtensionIcon: true,
  });
  await BrowserTestUtils.withNewTab({ gBrowser, url }, async function () {
    await promiseIdentityBoxExtension;
    confirmExtensionPage();
    is(gURLBar.value, "", "The URL bar is blank");
  });

  const promiseIdentityBoxDefault = waitForIdentityBoxMutation({
    expectExtensionIcon: false,
  });
  await extension.unload();
  await promiseIdentityBoxDefault;

  confirmDefaults();
});
