/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { NetUtil } = ChromeUtils.importESModule(
  "resource://gre/modules/NetUtil.sys.mjs"
);

function assertResourceNotPackaged(uri) {
  info(`Checking that the resource is not packaged: ${uri}`);
  let missing = false;
  try {
    const stream = NetUtil.newChannel({
      uri,
      loadUsingSystemPrincipal: true,
      // Missing resources are expected for this existence probe.
      contentPolicyType: Ci.nsIContentPolicy.TYPE_FETCH,
    }).open();
    stream.close();
  } catch (error) {
    if (
      error.result !== Cr.NS_ERROR_FILE_NOT_FOUND &&
      error.result !== Cr.NS_ERROR_NOT_AVAILABLE
    ) {
      throw error;
    }
    missing = true;
  }
  Assert.ok(missing, uri);
}

add_setup(function () {
  for (const uri of [
    "resource://gre/modules/BrowserUtils.sys.mjs",
    "moz-src:///browser/components/DesktopActorRegistry.sys.mjs",
    "moz-src:///browser/components/sharing/SharePageAction.sys.mjs",
    "moz-src:///browser/components/sharing/SharingUtils.sys.mjs",
  ]) {
    const stream = NetUtil.newChannel({
      uri,
      loadUsingSystemPrincipal: true,
      contentPolicyType: Ci.nsIContentPolicy.TYPE_FETCH,
    }).open();
    Assert.greater(
      stream.available(),
      0,
      `Packaged module is readable: ${uri}`
    );
    stream.close();
  }
});

add_task(function test_browser_glue_startup_initialization() {
  const { BrowserGlue } = ChromeUtils.importESModule(
    "moz-src:///browser/components/BrowserGlue.sys.mjs"
  );
  Assert.equal(
    typeof BrowserGlue.prototype._init,
    "function",
    "The startup constructor must retain its shared initialization method"
  );
});

add_task(function test_context_menu_import_without_pdf() {
  const { nsContextMenu } = ChromeUtils.importESModule(
    "chrome://browser/content/nsContextMenu.sys.mjs"
  );
  Assert.equal(typeof nsContextMenu, "function");
});

add_task(function test_disabled_features_cannot_be_reenabled() {
  Assert.ok(!("@mozilla.org/login-manager;1" in Cc));
  Assert.ok(!("@mozilla.org/weave/service;1" in Cc));
  Assert.ok(!("@mozilla.org/browser/synced-bookmarks-merger;1" in Cc));
  Assert.ok(!("@mozilla.org/network/protocol/about;1?what=sync-log" in Cc));
  for (const uri of [
    "chrome://browser/content/places/places.xhtml",
    "chrome://browser/content/places/places.js",
    "resource://app/defaults/settings/main/ai-window-prompts.json",
    "resource://app/defaults/settings/main/newtab-section-layouts.json",
    "resource://app/defaults/settings/main/newtab-sections-ordering.json",
    "resource://app/defaults/settings/main/newtab-wallpapers-v2.json",
    "resource://app/defaults/settings/main/sites-classification.json",
    "resource://app/defaults/settings/main/top-sites.json",
    "resource://app/defaults/settings/main/translations-models.json",
    "resource://app/defaults/settings/main/translations-wasm.json",
    "chrome://browser/content/monitor-card.mjs",
    "chrome://browser/content/vpn-card.mjs",
    "resource:///modules/AboutHomeStartupCache.sys.mjs",
    "resource:///modules/AboutNewTabRedirector.sys.mjs",
    "moz-src:///browser/components/newtab/AboutNewTabComponents.sys.mjs",
    "resource://gre/modules/FxAccounts.sys.mjs",
    "resource://gre/modules/FirefoxRelay.sys.mjs",
    "resource://gre/modules/FirefoxRelayUtils.sys.mjs",
    "resource://gre/modules/FormScenarios.sys.mjs",
    "resource://gre/modules/SignUpFormRuleset.sys.mjs",
    "resource://gre/actors/FormHandlerChild.sys.mjs",
    "resource://gre/actors/FormHandlerParent.sys.mjs",
    "resource://gre/modules/LoginManager.sys.mjs",
    "resource://gre/modules/LoginManagerChild.sys.mjs",
    "resource://gre/modules/LoginManagerParent.sys.mjs",
    "resource://gre/modules/LoginStore.sys.mjs",
    "resource://gre/modules/shared/NewPasswordModel.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustDbCrypto.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustInitRustComponents.sys.mjs",
    "resource://gre/modules/storage-json.sys.mjs",
    "resource://gre/modules/storage-rust.sys.mjs",
    "resource://gre/modules/shared/PasswordGenerator.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustLogins.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustBreachAlerts.sys.mjs",
    "resource://gre/modules/PasswordRulesManager.sys.mjs",
    "resource://gre/modules/shared/PasswordRulesParser.sys.mjs",
    "resource://services-sync/main.sys.mjs",
    "resource://gre/modules/SyncedBookmarksMirror.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustAdsClient.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustTabs.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustSync15.sys.mjs",
    "moz-src:///browser/components/urlbar/QuickSuggest.sys.mjs",
    "moz-src:///browser/components/urlbar/UrlbarProviderQuickSuggest.sys.mjs",
    "resource://gre/modules/ContentRelevancyManager.sys.mjs",
    "moz-src:///browser/modules/ContextId.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustSuggest.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustRelevancy.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustContextId.sys.mjs",
    "chrome://mozapps/content/extensions/components/discovery-pane.mjs",
    "chrome://mozapps/content/extensions/components/recommended-addon-list.mjs",
    "chrome://mozapps/content/extensions/components/taar-notice.mjs",
    "resource://normandy/Normandy.sys.mjs",
    "moz-src:///browser/components/pagedata/PageDataService.sys.mjs",
    "resource://gre/actors/PageExtractorParent.sys.mjs",
    "resource://gre/actors/PageExtractorChild.sys.mjs",
    "moz-src:///browser/components/uitour/UITour.sys.mjs",
    "moz-src:///browser/components/referrals/Referrals.sys.mjs",
    "moz-src:///browser/components/ipprotection/IPProtection.sys.mjs",
    "moz-src:///browser/components/sharing/ContentSharingUtils.sys.mjs",
  ]) {
    assertResourceNotPackaged(uri);
  }
});

add_task(function test_inference_is_not_packaged() {
  for (const uri of [
    "chrome://global/content/ml/EngineProcess.sys.mjs",
    "chrome://global/content/ml/ModelHub.sys.mjs",
    "moz-src:///toolkit/components/ml/textgeneration/TextGenerationEngine.sys.mjs",
    "moz-src:///browser/components/aiwindow/ui/modules/AIWindow.sys.mjs",
    "moz-src:///browser/components/genai/GenAI.sys.mjs",
    "chrome://browser/content/multilineeditor/multiline-editor.mjs",
    "chrome://browser/content/multilineeditor/prosemirror.bundle.mjs",
    "resource://pdf.js/PdfJsAIFeature.sys.mjs",
    "resource://gre/actors/TranslationsParent.sys.mjs",
    "resource://gre/modules/addons/ModelHubProvider.sys.mjs",
  ]) {
    assertResourceNotPackaged(uri);
  }
  for (const name of ["libmozinference.so", "libonnxruntime.so"]) {
    const library = Services.dirsvc.get("GreD", Ci.nsIFile);
    library.append(name);
    Assert.ok(!library.exists(), name);
  }
});

add_task(async function test_extension_storage_works_without_accounts() {
  const bindings = ChromeUtils.importESModule(
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustWebextstorage.sys.mjs"
  );
  Assert.ok(!("WebExtStorageBridgedEngine" in bindings));
  Assert.ok(!("bridgedEngine" in bindings.WebExtStorageStore.prototype));
  Assert.ok(!("getSyncedChanges" in bindings.WebExtStorageStore.prototype));
  const { extensionStorageSync } = ChromeUtils.importESModule(
    "resource://gre/modules/ExtensionStorageSync.sys.mjs"
  );
  const extension = { id: "downstream-storage-test@example.com" };
  try {
    await extensionStorageSync.set(extension, { setting: "local value" });
    Assert.deepEqual(await extensionStorageSync.get(extension, null), {
      setting: "local value",
    });
  } finally {
    await extensionStorageSync.clear(extension);
  }
});

add_task(async function test_builtin_autofill_never_opens_storage() {
  for (const uri of [
    "resource://autofill/FormAutofill.sys.mjs",
    "resource://autofill/FormAutofillStorage.sys.mjs",
    "resource://gre/modules/shared/FormAutofillUtils.sys.mjs",
    "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustAutofill.sys.mjs",
    "chrome://formautofill/content/manageAddresses.xhtml",
    "chrome://formautofill/content/manageCreditCards.xhtml",
  ]) {
    assertResourceNotPackaged(uri);
  }
  Assert.equal(ChromeUtils.getFormAutofillConfidences, undefined);
  for (const name of ["autofill-profiles.json", "autofill.db"]) {
    const file = Services.dirsvc.get("ProfD", Ci.nsIFile);
    file.append(name);
    Assert.ok(!file.exists(), `Built-in autofill did not create ${name}`);
  }
});

add_task(async function test_migration_offers_only_retained_data() {
  const { MigratorBase } = ChromeUtils.importESModule(
    "moz-src:///browser/components/migration/MigratorBase.sys.mjs"
  );
  const { MigrationUtils } = ChromeUtils.importESModule(
    "moz-src:///browser/components/migration/MigrationUtils.sys.mjs"
  );
  const types = MigrationUtils.resourceTypes;
  /** Browser data source used by the resource filtering test. */
  class SourceMigrator extends MigratorBase {
    async getResources() {
      return [
        types.BOOKMARKS,
        types.HISTORY,
        types.PASSWORDS,
        types.FORMDATA,
        types.PAYMENT_METHODS,
      ].map(type => ({ type }));
    }
  }
  const migrator = new SourceMigrator();
  const profile = { id: "source-profile" };
  Assert.equal(
    await migrator.getMigrateData(profile),
    types.BOOKMARKS | types.HISTORY | types.FORMDATA
  );
  Assert.equal(
    await migrator.getMigrateData(profile),
    types.BOOKMARKS | types.HISTORY | types.FORMDATA,
    "Cached migration results retain the same exclusions"
  );
});

add_task(async function test_backup_and_restore_exclude_builtin_fill_data() {
  const { CredentialsAndSecurityBackupResource } = ChromeUtils.importESModule(
    "moz-src:///browser/components/backup/resources/CredentialsAndSecurityBackupResource.sys.mjs"
  );
  const base = PathUtils.join(PathUtils.profileDir, "downstream-backup-test");
  const source = PathUtils.join(base, "source");
  const backup = PathUtils.join(base, "backup");
  const restored = PathUtils.join(base, "restored");
  for (const dir of [source, backup, restored]) {
    await IOUtils.makeDirectory(dir, { createAncestors: true });
  }
  const excluded = [
    "logins.json",
    "logins-backup.json",
    "logins.db",
    "autofill-profiles.json",
    "autofill.db",
  ];
  try {
    for (const name of ["pkcs11.txt", ...excluded]) {
      await IOUtils.writeUTF8(PathUtils.join(source, name), "fixture data");
    }
    const credentials = new CredentialsAndSecurityBackupResource();
    await credentials.backup(backup, source, true);
    Assert.ok(
      await IOUtils.exists(PathUtils.join(backup, "pkcs11.txt")),
      "Security configuration is still backed up"
    );
    for (const name of excluded) {
      Assert.ok(!(await IOUtils.exists(PathUtils.join(backup, name))), name);
    }
    // Restore an archive made before these features were disabled.
    await credentials.recover(null, source, restored);
    Assert.ok(
      await IOUtils.exists(PathUtils.join(restored, "pkcs11.txt")),
      "Security configuration is still restored"
    );
    for (const name of excluded) {
      Assert.ok(!(await IOUtils.exists(PathUtils.join(restored, name))), name);
    }
  } finally {
    await IOUtils.remove(base, { recursive: true });
  }
});

add_task(function test_enterprise_policy_cannot_enable_content_scanning() {
  const { Policies } = ChromeUtils.importESModule(
    "resource:///modules/policies/Policies.sys.mjs"
  );
  Assert.equal(Policies.ContentAnalysis, undefined);
  Assert.ok(!("@mozilla.org/contentanalysis;1" in Cc));
  for (const uri of [
    "resource://gre/modules/ContentAnalysisUtils.sys.mjs",
    "resource://gre/modules/ContentAnalysisWasmRunner.sys.mjs",
    "moz-src:///browser/components/contentanalysis/content/ContentAnalysis.sys.mjs",
  ]) {
    assertResourceNotPackaged(uri);
  }
});

add_task(function test_removed_features_have_no_internal_pages() {
  for (const name of [
    "aichatcontent",
    "smartformfillreview",
    "smartpage",
    "smartwindowtasks",
    "referrals",
  ]) {
    Assert.ok(
      !(`@mozilla.org/network/protocol/about;1?what=${name}` in Cc),
      name
    );
  }
  function channelFor(name) {
    return Services.io.newChannelFromURI(
      Services.io.newURI(`about:${name}`),
      null,
      Services.scriptSecurityManager.getSystemPrincipal(),
      null,
      Ci.nsILoadInfo.SEC_ALLOW_CROSS_ORIGIN_SEC_CONTEXT_IS_NULL,
      Ci.nsIContentPolicy.TYPE_DOCUMENT
    );
  }
  Assert.ok(channelFor("preferences"), "Ordinary settings remain accessible");
  for (const name of ["asrouter", "messagepreview", "welcome"]) {
    Assert.ok(
      !(`@mozilla.org/network/protocol/about;1?what=${name}` in Cc),
      name
    );
  }
  for (const name of ["logins", "loginsimportreport"]) {
    Assert.ok(
      !(`@mozilla.org/network/protocol/about;1?what=${name}` in Cc),
      name
    );
  }
});

add_task(async function test_pdf_viewer_is_excluded_but_downloads_work() {
  for (const uri of [
    "resource://pdf.js/web/viewer.html",
    "resource://pdf.js/build/pdf.mjs",
    "resource://gre/modules/pdfjs.sys.mjs",
    "moz-src:///toolkit/actors/AboutPDFParent.sys.mjs",
    "moz-src:///toolkit/actors/AboutPDFChild.sys.mjs",
  ]) {
    assertResourceNotPackaged(uri);
  }
  Assert.ok(!("@mozilla.org/network/protocol/about;1?what=pdf" in Cc));
  Assert.ok(!("@mozilla.org/streamconv;1?from=application/pdf&to=*/*" in Cc));

  const { DownloadsViewableInternally } = ChromeUtils.importESModule(
    "moz-src:///browser/components/downloads/DownloadsViewableInternally.sys.mjs"
  );
  DownloadsViewableInternally.register();
  Assert.equal(
    DownloadsViewableInternally._shouldViewDownloadInternally(
      "application/pdf",
      "pdf"
    ),
    false
  );
  Assert.equal(
    DownloadsViewableInternally._shouldViewDownloadInternally(
      "image/svg+xml",
      "svg"
    ),
    true
  );

  const { HttpServer } = ChromeUtils.importESModule(
    "resource://testing-common/httpd.sys.mjs"
  );
  const { Downloads } = ChromeUtils.importESModule(
    "resource://gre/modules/Downloads.sys.mjs"
  );
  const server = new HttpServer();
  const contents = "%PDF-1.4\n% Downstream download fixture\n%%EOF\n";
  server.registerPathHandler("/document.pdf", (request, response) => {
    response.setHeader("Content-Type", "application/pdf", false);
    response.write(contents);
  });
  server.start(-1);
  const target = PathUtils.join(
    PathUtils.profileDir,
    "downstream-download.pdf"
  );
  let download;
  try {
    download = await Downloads.createDownload({
      source: `http://127.0.0.1:${server.identity.primaryPort}/document.pdf`,
      target,
    });
    await download.start();
    Assert.ok(download.succeeded);
    Assert.equal(await IOUtils.readUTF8(target), contents);
  } finally {
    await download?.finalize(true);
    await IOUtils.remove(target, { ignoreAbsent: true });
    await new Promise(resolve => server.stop(resolve));
  }
});

add_task(
  async function test_recommended_sites_are_absent_without_disabling_local_sites() {
    const { TopSites, DEFAULT_TOP_SITES } = ChromeUtils.importESModule(
      "resource:///modules/topsites/TopSites.sys.mjs"
    );
    Assert.equal(TopSites._getRemoteConfig, undefined);
    const pref = "browser.topsites.defaultSites";
    const sandbox = sinon.createSandbox();
    try {
      const refresh = sandbox.stub(TopSites, "refresh").resolves();
      Services.prefs.setStringPref(pref, "https://example.com/");
      await TopSites._readDefaults();
      Assert.deepEqual(
        DEFAULT_TOP_SITES.map(site => site.url),
        ["https://example.com/"]
      );
      Assert.ok(refresh.calledOnce, "Local site refresh still runs");
    } finally {
      sandbox.restore();
      Services.prefs.clearUserPref(pref);
      DEFAULT_TOP_SITES.length = 0;
    }
  }
);

add_task(function test_browser_messaging_is_not_packaged() {
  for (const uri of [
    "resource:///modules/asrouter/ASRouter.sys.mjs",
    "resource:///modules/asrouter/OnboardingMessageProvider.sys.mjs",
    "resource:///actors/ASRouterParent.sys.mjs",
    "resource:///actors/AboutWelcomeParent.sys.mjs",
    "resource://messaging-system/lib/SpecialMessageActions.sys.mjs",
    "chrome://browser/content/spotlight.html",
  ]) {
    assertResourceNotPackaged(uri);
  }
});

add_task(async function test_background_task_process() {
  const { BackgroundTasksTestUtils } = ChromeUtils.importESModule(
    "resource://testing-common/BackgroundTasksTestUtils.sys.mjs"
  );
  BackgroundTasksTestUtils.init(globalThis);
  Assert.equal(await BackgroundTasksTestUtils.do_backgroundtask("success"), 0);
  Assert.equal(
    await BackgroundTasksTestUtils.do_backgroundtask("not_found"),
    2
  );
});

add_task(function test_main_executable_uses_configured_directory() {
  const { AppConstants } = ChromeUtils.importESModule(
    "resource://gre/modules/AppConstants.sys.mjs"
  );
  const executable = Services.dirsvc.get("XREAppBin", Ci.nsIFile);
  executable.append(AppConstants.MOZ_APP_NAME);
  Assert.ok(executable.isFile(), "Main application executable is available");
  Assert.ok(executable.isExecutable(), "Main application can be launched");
});

add_task(function test_native_resources_use_shared_directory() {
  const resources = Services.dirsvc.get("XREAppResources", Ci.nsIFile);
  const handler = Services.io
    .getProtocolHandler("resource")
    .QueryInterface(Ci.nsIResProtocolHandler);
  for (const name of ["gre", "app"]) {
    let uri = handler.getSubstitution(name);
    while (uri.schemeIs("jar")) {
      uri = uri.QueryInterface(Ci.nsIJARURI).JARFile;
    }
    let directory = uri.QueryInterface(Ci.nsIFileURL).file;
    if (!directory.isDirectory()) {
      directory = directory.parent;
    }
    const expected = resources.clone();
    if (name == "app") {
      expected.append("browser");
    }
    Assert.ok(
      directory.equals(expected),
      `${name} resources use the data directory`
    );
  }
  const defaults = Services.dirsvc.get("DefRt", Ci.nsIFile);
  const expectedDefaults = resources.clone();
  expectedDefaults.append("defaults");
  Assert.ok(defaults.equals(expectedDefaults));
  const prefs = Services.dirsvc.get("PrfDef", Ci.nsIFile);
  const expectedPrefs = defaults.clone();
  expectedPrefs.append("pref");
  Assert.ok(prefs.equals(expectedPrefs));
  prefs.append("channel-prefs.js");
  Assert.ok(prefs.isFile(), "The startup channel preferences remain available");
  const { AppConstants } = ChromeUtils.importESModule(
    "resource://gre/modules/AppConstants.sys.mjs"
  );
  Assert.equal(
    Services.prefs.getDefaultBranch("").getStringPref("app.update.channel"),
    AppConstants.MOZ_UPDATE_CHANNEL,
    "Startup reads the configured channel from the default preferences"
  );

  const distribution = Services.dirsvc.get("XREAppDist", Ci.nsIFile);
  const expectedDistribution = resources.clone();
  expectedDistribution.append("distribution");
  Assert.ok(distribution.equals(expectedDistribution));

  const chrome = Services.dirsvc.get("AChrom", Ci.nsIFile);
  const expectedChrome = resources.clone();
  expectedChrome.appendRelativePath("browser/chrome");
  Assert.ok(
    chrome.equals(expectedChrome),
    "Native icons use the shared resource root"
  );
  const res = Services.dirsvc.get("ARes", Ci.nsIFile);
  const expectedRes = resources.clone();
  expectedRes.append("res");
  Assert.ok(
    res.equals(expectedRes),
    "Raw resources use the shared resource root"
  );
  chrome.appendRelativePath("icons/default/default16.png");
  Assert.ok(
    chrome.isFile(),
    "The native window icon is available at its configured location"
  );
});
