/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_removed_pages_and_local_settings() {
  for (const id of ["viewGenaiChatSidebarKb", "menu_newAIWindow", "Tools:AIWindow", "content-analysis-panel"]) {
    is(document.getElementById(id), null, id);
  }
  const tab = await openPrefsTab("general");
  try {
    const browser = gBrowser.selectedBrowser;
    const doc = browser.contentDocument;
    for (const id of [
      "category-sync",
      "category-ai-features",
      "category-more-from-mozilla",
      "category-passwords-autofill",
    ]) {
      is(doc.getElementById(id), null, id);
    }
    ok(!doc.getElementById("category-general").hidden);
    ok(doc.getElementById("category-privacy"));
    ok(doc.getElementById("category-languages"));
    ok(doc.getElementById("category-experimental"), "Firefox Labs remains available");
    const findPane = name => Array.from(doc.querySelectorAll("setting-pane"))
      .find(pane => pane.name === name);
    const general = findPane("paneGeneral");
    ok(general, "Local browser settings remain accessible");
    await browser.contentWindow.gotoPref("paneLanguages");
    ok(!findPane("paneTranslations"));
    await browser.contentWindow.gotoPref("panePrivacy");
    ok(!findPane("paneDnsOverHttps"));
    for (const id of ["DoHCategory", "dohBox"]) {
      const element = doc.getElementById(id);
      ok(!element || BrowserTestUtils.isHidden(element),
        `${id} is absent or hidden after navigating to Privacy`);
    }
    ok(!findPane("paneManagePayments"));
    ok(!findPane("paneManageAddresses"));
    ok(!findPane("paneManagePersonalInfo"));
    const passwordGroup = doc.getElementById("passwordsGroup");
    ok(!passwordGroup || BrowserTestUtils.isHidden(passwordGroup),
      "The disabled password manager has no visible settings");
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_history_uses_firefox_view() {
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  const url = "https://example.com/old-downstream-history";
  await PlacesUtils.history.insert({
    url,
    visits: [{ date: new Date(Date.now() - 100 * 86400000) }],
  });
  registerCleanupFunction(() => PlacesUtils.history.remove(url));
  const opened = BrowserTestUtils.waitForNewTab(
    gBrowser,
    "about:firefoxview#history",
    true
  );
  PlacesCommandHook.showPlacesOrganizer("History");
  const tab = await opened;
  try {
    is(gBrowser.selectedTab, tab, "History opens in Firefox View");
    await SpecialPowers.spawn(tab.linkedBrowser, [url], async historyURL => {
      Assert.ok(content.document.querySelector('[view="history"]'));
      const page = content.wrappedJSObject;
      await page.customElements.whenDefined("view-history");
      const view = page.document.querySelector('view-history[type="page"]');
      await view.controller.updateCache();
      Assert.ok(
        view.controller.historyVisits.some(card =>
          card.items.some(visit => visit.url === historyURL)
        ),
        "History older than 60 days remains accessible without Library"
      );
      Assert.equal(content.document.querySelector('[view="chats"]'), null);
      Assert.equal(content.document.querySelector('[view="syncedtabs"]'), null);
    });
    is(Services.wm.getMostRecentWindow("Places:Organizer"), null);
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_diagnostics_excludes_removed_services() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "about:support" },
    async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        Assert.equal(content.document.getElementById("content-analysis"), null);
      });
    }
  );
});

add_task(async function test_extensions_can_fill_standard_forms() {
  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      manifest_version: 2,
      content_scripts: [{
        matches: ["https://example.com/*"],
        js: ["fill.js"],
        run_at: "document_idle",
      }],
    },
    background: async function () {
      const result = await browser.i18n.detectLanguage(
        "This is a long English sentence about reading books, browsing websites, " +
        "and using a browser extension to recognize the language of a web page."
      );
      browser.test.sendMessage("detected-language", result);
    },
    files: {
      "fill.js": function () {
        const values = {
          email: "test@example.com",
          address: "Example Street",
          card: "4111111111111111",
          username: "extension-user",
          password: "extension-password",
        };
        const result = {};
        for (const input of document.querySelectorAll("form input")) {
          input.value = values[input.name];
          input.dispatchEvent(new Event("input", { bubbles: true }));
          result[input.name] = {
            value: input.value,
            receivedInput: input.dataset.receivedInput,
          };
        }
        browser.test.sendMessage("filled", result);
      },
    },
  });
  await extension.startup();
  try {
    const detection = await extension.awaitMessage("detected-language");
    ok(detection.languages.some(item => item.language === "en"),
      "Extensions retain local language detection without page translation");
    const filled = extension.awaitMessage("filled");
    const url = getRootDirectory(gTestPath).replace(
      "chrome://mochitests/content",
      "https://example.com"
    ) + "file_downstream_form.html";
    await BrowserTestUtils.withNewTab({ gBrowser, url }, async () => {
      const result = await filled;
      for (const [name, value] of [
        ["email", "test@example.com"],
        ["address", "Example Street"],
        ["card", "4111111111111111"],
        ["username", "extension-user"],
        ["password", "extension-password"],
      ]) {
        is(result[name].value, value, `The extension filled ${name}`);
        is(result[name].receivedInput, "true", `The page received input for ${name}`);
      }
    });
  } finally {
    await extension.unload();
  }
});

add_task(async function test_local_share_panel_without_accounts() {
  const { SharePageAction } = ChromeUtils.importESModule(
    "moz-src:///browser/components/sharing/SharePageAction.sys.mjs"
  );
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.share-button.enabled", true]],
  });
  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser, url: "https://example.com/" },
      async () => {
        SharePageAction.updateButtonVisibility(window);
        const button = document.getElementById("share-button");
        ok(button && BrowserTestUtils.isVisible(button));
        const shown = BrowserTestUtils.waitForEvent(
          window,
          "popupshown",
          false,
          event => event.target.id === "share-panel"
        );
        EventUtils.synthesizeMouseAtCenter(button, {});
        const panel = document.getElementById("share-panel");
        try {
          await shown;
          for (const id of [
            "share-panel-send-to-device",
            "share-panel-deviceView",
          ]) {
            is(document.getElementById(id), null, id);
          }
          for (const id of [
            "share-panel-copy-link",
            "share-panel-mail",
            "share-panel-qr-code",
          ]) {
            ok(BrowserTestUtils.isVisible(document.getElementById(id)), id);
          }
        } finally {
          if (panel.state !== "closed") {
            const hidden = BrowserTestUtils.waitForPopupEvent(panel, "hidden");
            panel.hidePopup();
            await hidden;
          }
        }
      }
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_no_pdf_viewer_advertised_or_offered_in_settings() {
  for (const id of [
    "appmenu-edit-pdf-button",
    "menu_editPDF",
    "cmd_editPDF",
    "appmenu-abouttranslations-button",
    "appMenu-translate-button",
    "cmd_translate",
    "cmd_openAboutTranslations",
  ]) {
    ok(!document.getElementById(id), `Excluded feature has no menu or command: ${id}`);
  }
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "https://example.com/" },
    async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        Assert.equal(content.navigator.pdfViewerEnabled, false);
        Assert.equal(content.navigator.plugins.length, 0);
        Assert.equal(content.navigator.mimeTypes.length, 0);
      });
    }
  );
  const tab = await openPrefsTab("downloads");
  try {
    const doc = gBrowser.selectedBrowser.contentDocument;
    const findRow = () => doc.querySelector(
      '#applicationsHandlersView moz-box-item[type="application/pdf"]'
    );
    const saveSelector = `moz-option[action="${Ci.nsIHandlerInfo.saveToDisk}"]`;
    await TestUtils.waitForCondition(
      () => findRow()?.querySelector(saveSelector),
      "The PDF handler and its download action have loaded"
    );
    const row = findRow();
    ok(!row.querySelector(
      `moz-option[action="${Ci.nsIHandlerInfo.handleInternally}"]`
    ), "The settings do not offer the excluded viewer");
    ok(row.querySelector(
      `moz-option[action="${Ci.nsIHandlerInfo.alwaysAsk}"]`
    ), "Asking how to open PDF files remains available");
  } finally {
    BrowserTestUtils.removeTab(tab);
  }
});

add_task(async function test_clipboard_snapshots_without_content_analysis() {
  const clipboard = Cc["@mozilla.org/widget/clipboard;1"].getService(Ci.nsIClipboard);
  const helper = Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper);
  const text = "Clipboard without enterprise scanning";
  helper.copyString(text);
  try {
    const snapshot = clipboard.getDataSnapshotSync(
      ["text/plain"], Ci.nsIClipboard.kGlobalClipboard
    );
    ok(snapshot.valid, "A normal clipboard snapshot is available");
    const transferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
      Ci.nsITransferable
    );
    transferable.init(null);
    transferable.addDataFlavor("text/plain");
    await new Promise((resolve, reject) => {
      snapshot.getData(transferable, result => {
        if (Components.isSuccessCode(result)) {
          resolve();
        } else {
          reject(Components.Exception("Clipboard snapshot read failed", result));
        }
      });
    });
    const data = {};
    transferable.getTransferData("text/plain", data);
    is(data.value.QueryInterface(Ci.nsISupportsString).data, text,
      "The normal asynchronous clipboard callback returns the copied text");
  } finally {
    clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard);
  }
});

add_task(async function test_protections_has_no_disabled_service_activity() {
  await BrowserTestUtils.withNewTab({ gBrowser, url: "about:protections" }, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      const page = content.wrappedJSObject;
      const { ContentTaskUtils } = ChromeUtils.importESModule(
        "resource://testing-common/ContentTaskUtils.sys.mjs"
      );
      await ContentTaskUtils.waitForCondition(() =>
        !content.document.querySelector(".lockwise-card, .monitor-card, .vpn-card, .vpn-banner, #mobile-hanger")
      );
      Assert.ok(content.document.getElementById("graph-wrapper"),
        "Ordinary site protection statistics remain available");
    });
  });
});

add_task(async function test_newtab_extension_without_builtin_home() {
  const { AboutNewTab } = ChromeUtils.importESModule(
    "resource:///modules/AboutNewTab.sys.mjs"
  );
  is(AboutNewTab.newTabURL, "about:blank", "The default new tab is blank");
  const extension = ExtensionTestUtils.loadExtension({
    useAddonManager: "temporary",
    manifest: {
      browser_specific_settings: { gecko: { id: "downstream-newtab@mochi.test" } },
      chrome_url_overrides: { newtab: "newtab.html" },
    },
    files: { "newtab.html": "<!DOCTYPE html><title>Extension new tab</title>" },
  });
  await extension.startup();
  try {
    const url = `moz-extension://${extension.uuid}/newtab.html`;
    is(AboutNewTab.newTabURL, url, "The extension controls the new tab URL");
    const tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, url);
    try {
      is(tab.linkedBrowser.currentURI.spec, url, "The extension page loads");
    } finally {
      BrowserTestUtils.removeTab(tab);
    }
  } finally {
    await extension.unload();
  }
  is(AboutNewTab.newTabURL, "about:blank", "Unloading restores the blank default");
});
