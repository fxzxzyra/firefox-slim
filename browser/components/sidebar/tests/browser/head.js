/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);
ChromeUtils.defineLazyGetter(this, "SidebarTestUtils", () => {
  const { SidebarTestUtils: utils } = ChromeUtils.importESModule(
    "resource://testing-common/SidebarTestUtils.sys.mjs"
  );
  utils.init(this);
  return utils;
});
const SIDEBAR_TEST_PANELS = {};
const SIDEBAR_TEST_EXTENSION_IDS = {};

async function setupSidebarTestPanels() {
  const extensions = [];
  registerCleanupFunction(async () => {
    SidebarController.hide();
    for (const extension of extensions.reverse()) {
      await extension.unload();
    }
  });
  for (const name of ["first", "second", "third"]) {
    const extension = ExtensionTestUtils.loadExtension({
      useAddonManager: "temporary",
      incognitoOverride: "spanning",
      manifest: {
        sidebar_action: {
          default_panel: "panel.html",
          default_title: `Test panel ${name}`,
          open_at_install: false,
        },
      },
      files: { "panel.html": "<!doctype html><title>Sidebar test</title>" },
    });
    await extension.startup();
    extensions.push(extension);
    SIDEBAR_TEST_EXTENSION_IDS[name] = extension.id;
    SIDEBAR_TEST_PANELS[name] = SidebarController.getExtensions().find(
      panel => panel.extensionId === extension.id
    ).view;
  }
}

const imageBuffer = imageBufferFromDataURI(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="
);

function imageBufferFromDataURI(encodedImageData) {
  const decodedImageData = atob(encodedImageData);
  return Uint8Array.from(decodedImageData, byte => byte.charCodeAt(0)).buffer;
}

const SIDEBAR_VISIBILITY_PREF = "sidebar.visibility";
const POSITION_SETTING_PREF = "sidebar.position_start";
const VERTICAL_TABS_PREF = "sidebar.verticalTabs";
const kPrefCustomizationState = "browser.uiCustomization.state";
const kPrefCustomizationHorizontalTabstrip =
  "browser.uiCustomization.horizontalTabstrip";
const kPrefCustomizationNavBarWhenVerticalTabs =
  "browser.uiCustomization.navBarWhenVerticalTabs";

const MODIFIED_PREFS = Object.freeze([
  kPrefCustomizationState,
  kPrefCustomizationHorizontalTabstrip,
  kPrefCustomizationNavBarWhenVerticalTabs,
  "sidebar.new-sidebar.has-used",
  "browser.engagement.home-button.has-removed",
  "browser.engagement.home-button.has-removed",
  "browser.engagement.sidebar-button.has-used",
  "browser.toolbarbuttons.introduced.sidebar-button",
]);

function clearModifiedPrefs() {
  for (const pref of MODIFIED_PREFS) {
    Services.prefs.clearUserPref(pref);
  }
}

// Ensure we clear any previous pref values
clearModifiedPrefs();

/* global browser */
const extData = {
  manifest: {
    sidebar_action: {
      default_icon: {
        16: "icon.png",
        32: "icon@2x.png",
      },
      default_panel: "default.html",
      default_title: "Default Title",
    },
  },
  useAddonManager: "temporary",

  files: {
    "default.html": `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"/>
          <script src="sidebar.js"></script>
          </head>
          <body>
          A Test Sidebar
          </body></html>
        `,
    "sidebar.js": function () {
      window.onload = () => {
        browser.test.sendMessage("sidebar");
      };
    },
    "1.html": `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"/></head>
          <body>
          A Test Sidebar
          </body></html>
        `,
    "icon.png": imageBuffer,
    "icon@2x.png": imageBuffer,
    "updated-icon.png": imageBuffer,
  },

  background() {
    browser.test.onMessage.addListener(async ({ msg, data }) => {
      switch (msg) {
        case "set-icon":
          await browser.sidebarAction.setIcon({ path: data });
          break;
        case "set-panel":
          await browser.sidebarAction.setPanel({ panel: data });
          break;
        case "set-title":
          await browser.sidebarAction.setTitle({ title: data });
          break;
        case "reload-extension":
          browser.runtime.reload();
          break;
      }
      browser.test.sendMessage("done");
    });
  },
};

// Ensure each test leaves the sidebar in its initial state when it completes
SidebarTestUtils.restoreStateAtCleanup(window);

registerCleanupFunction(async () => {
  // Reset the Glean events after each test.
  Services.fog.testResetFOG();
  clearModifiedPrefs();
});

function waitForBrowserWindowActive(win) {
  // eslint-disable-next-line consistent-return
  return new Promise(resolve => {
    if (Services.focus.activeWindow == win) {
      resolve();
    } else {
      return BrowserTestUtils.waitForEvent(win, "activate");
    }
  });
}

async function openAndWaitForContextMenu(popup, button, onShown) {
  const menuShownPromise = BrowserTestUtils.waitForPopupEvent(popup, "shown");
  button.scrollIntoView();

  const eventDetails = { type: "contextmenu", button: 2 };
  EventUtils.synthesizeMouseAtCenter(
    button,
    eventDetails,
    // eslint-disable-next-line mozilla/use-documentGlobal
    button.ownerDocument.defaultView
  );
  await menuShownPromise;
  if (onShown) {
    await onShown();
  }
  return popup;
}

function isActiveElement(el) {
  return el.getRootNode().activeElement == el;
}

/**
 * Wait until Style and Layout information have been calculated and the paint
 * has occurred.
 *
 * @see https://firefox-source-docs.mozilla.org/performance/bestpractices.html
 */
async function waitForRepaint() {
  await SidebarController.waitUntilStable();
  return new Promise(resolve =>
    requestAnimationFrame(() => {
      Services.tm.dispatchToMainThread(resolve);
    })
  );
}

function cleanUpExtraTabs() {
  while (window.gBrowser.tabs.length > 1) {
    BrowserTestUtils.removeTab(window.gBrowser.tabs.at(-1));
  }
}

async function waitForElementHidden(elem, hidden = true) {
  info(`waitForElementHidden, expected: ${hidden}, current: ${elem.hidden}`);
  await BrowserTestUtils.waitForMutationCondition(
    elem,
    { attributes: true, attributeFilter: ["hidden"] },
    () => elem.hidden === hidden,
    { msg: `Element hidden should be ${hidden}` }
  );
}

registerCleanupFunction(() => {
  if (FirefoxViewHandler.tab) {
    BrowserTestUtils.removeTab(FirefoxViewHandler.tab);
  }
});
