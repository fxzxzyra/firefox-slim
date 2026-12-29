const PAGE = "about:logging";

const { PromptTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PromptTestUtils.sys.mjs"
);

function clearLoggingPrefs() {
  for (let pref of Services.prefs.getBranch("logging.").getChildList("")) {
    if (pref === "config.clear_on_startup") {
      // Do not reset logging.config.clear_on_startup which is set by the
      // testing framework.
      continue;
    }
    info(`Clearing: ${pref}`);
    Services.prefs.clearUserPref("logging." + pref);
  }

  // Clear devtools.performance.recording preferences that may be set by about:logging
  const devtoolsPrefs = [
    "devtools.performance.recording.preset.aboutlogging",
    "devtools.performance.recording.entries.aboutlogging",
    "devtools.performance.recording.threads.aboutlogging",
    "devtools.performance.recording.features.aboutlogging",
    "devtools.performance.popup.intro-displayed",
  ];

  for (let pref of devtoolsPrefs) {
    Services.prefs.clearUserPref(pref);
  }
}

async function clearUploadedProfilesDB() {
  const { deleteUploadedProfile, getAllUploadedProfiles } =
    ChromeUtils.importESModule(
      "chrome://global/content/aboutLogging/profileStorage.mjs"
    );

  for (let profile of await getAllUploadedProfiles()) {
    await deleteUploadedProfile(profile.id);
  }
}

function waitForVisible(doc, id) {
  return TestUtils.waitForCondition(() => {
    const element = doc.getElementById(id);
    return element && BrowserTestUtils.isVisible(element) ? element : null;
  }, `Waiting for #${id} to become visible`);
}

async function captureProfile(win) {
  const doc = win.document;
  const profiler = await waitForVisible(doc, "radio-logging-profiler");
  profiler.click();
  const toggle = doc.getElementById("toggle-logging-button");
  toggle.click();
  await win.profilerPromise();
  await Services.profiler.waitOnePeriodicSampling();
  toggle.click();
  return waitForVisible(doc, "upload-button");
}

async function uploadProfile(win, button) {
  const doc = win.document;
  button.click();
  ok(
    !doc.getElementById("uploading-progress-container").hidden,
    "Uploading displays progress"
  );
  await waitForVisible(doc, "uploaded-message-container");
  const url = doc.getElementById("uploaded-message-url").href;
  is(
    url,
    "https://profiler.firefox.com/public/24j1wmckznh8sj22zg1tsmg47dyfdtprj0g41s8",
    "The uploaded profile URL contains the token from the server"
  );
  return url;
}

// Before running, save any MOZ_LOG environment variable that might be preset,
// and restore them at the end of this test.
add_setup(async function saveRestoreLogModules() {
  let savedLogModules = Services.env.get("MOZ_LOG");
  Services.env.set("MOZ_LOG", "");
  registerCleanupFunction(() => {
    clearLoggingPrefs();
    info(" -- Restoring log modules: " + savedLogModules);
    Services.env.set("MOZ_LOG", savedLogModules);
  });
});

// Test that some UI elements are disabled in some cirumstances.
add_task(async function testElementsDisabled() {
  // This test needs a MOZ_LOG env var set.
  Services.env.set("MOZ_LOG", "example:4");
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      Assert.ok(
        $("#set-log-modules-button").disabled,
        "Because a MOZ_LOG env var is set by the harness, it should be impossible to set new log modules."
      );
    });
  });
  Services.env.set("MOZ_LOG", "");

  await BrowserTestUtils.withNewTab(
    PAGE + "?modules=example:5&output=profiler",
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        let $ = content.document.querySelector.bind(content.document);
        Assert.ok(
          !$("#some-elements-unavailable").hidden,
          "If a log modules are configured via URL params, a warning should be visible."
        );
        Assert.ok(
          $("#set-log-modules-button").disabled,
          "If a log modules are configured via URL params, some in-page elements should be disabled (button)."
        );
        Assert.ok(
          $("#log-modules").disabled,
          "If a log modules are configured via URL params, some in-page elements should be disabled (input)."
        );
        Assert.ok(
          $("#logging-preset-dropdown").disabled,
          "If a log modules are configured via URL params, some in-page elements should be disabled (dropdown)."
        );
        Assert.ok(
          $("#radio-logging-profiler").disabled &&
            $("#radio-logging-file").disabled,
          "If the ouptut type is configured via URL param, the radio buttons should be disabled."
        );
      });
    }
  );
  await BrowserTestUtils.withNewTab(
    PAGE + "?preset=media-playback",
    async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        let $ = content.document.querySelector.bind(content.document);
        Assert.ok(
          !$("#some-elements-unavailable").hidden,
          "If a preset is selected via URL, a warning should be displayed."
        );
        Assert.ok(
          $("#set-log-modules-button").disabled,
          "If a preset is selected via URL, some in-page elements should be disabled (button)."
        );
        Assert.ok(
          $("#log-modules").disabled,
          "If a preset is selected via URL, some in-page elements should be disabled (input)."
        );
        Assert.ok(
          $("#logging-preset-dropdown").disabled,
          "If a preset is selected via URL, some in-page elements should be disabled (dropdown)."
        );
      });
    }
  );
  clearLoggingPrefs();
});

// Test URL parameters
const modulesInURL = "example:4,otherexample:5";
const presetInURL = "media-playback";
const threadsInURL = "example,otherexample";
const profilerPresetInURL = "media";
add_task(async function testURLParameters() {
  await BrowserTestUtils.withNewTab(
    PAGE + "?modules=" + modulesInURL,
    async browser => {
      await SpecialPowers.spawn(browser, [modulesInURL], async modulesInURL => {
        let $ = content.document.querySelector.bind(content.document);
        Assert.ok(
          !$("#some-elements-unavailable").hidden,
          "If modules are selected via URL, a warning should be displayed."
        );
        var inInputSorted = $("#log-modules").value.split(",").sort().join(",");
        var modulesSorted = modulesInURL.split(",").sort().join(",");
        Assert.equal(
          modulesSorted,
          inInputSorted,
          "When selecting modules via URL params, the log modules aren't immediately set"
        );
      });
    }
  );
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: PAGE + "?preset=" + presetInURL,
    },
    async browser => {
      await SpecialPowers.spawn(browser, [presetInURL], async presetInURL => {
        let $ = content.document.querySelector.bind(content.document);
        Assert.ok(
          !$("#some-elements-unavailable").hidden,
          "If a preset is selected via URL, a warning should be displayed."
        );
        var inInputSorted = $("#log-modules").value.split(",").sort().join(",");
        var presetSorted = content
          .presets()
          [presetInURL].modules.split(",")
          .sort()
          .join(",");
        Assert.equal(
          inInputSorted,
          presetSorted,
          "When selecting a preset via URL params, the correct log modules are reflected in the input."
        );
      });
    }
  );
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: PAGE + "?profiler-preset=" + profilerPresetInURL,
    },
    async browser => {
      await SpecialPowers.spawn(browser, [profilerPresetInURL], async inURL => {
        let $ = content.document.querySelector.bind(content.document);
        // Threads override doesn't have a UI element, the warning shouldn't
        // be displayed.
        Assert.ok(
          $("#some-elements-unavailable").hidden,
          "When overriding the profiler preset, no warning is displayed on the page."
        );
        var inSettings = content.settings().profilerPreset;
        Assert.equal(
          inSettings,
          inURL,
          "When overriding the profiler preset via URL param, the correct preset is set in the logging manager settings."
        );
      });
    }
  );
  await BrowserTestUtils.withNewTab(PAGE + "?profilerstacks", async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      Assert.ok(
        !$("#some-elements-unavailable").hidden,
        "If the profiler stacks config is set via URL, a warning should be displayed."
      );
      Assert.ok(
        $("#with-profiler-stacks-checkbox").disabled,
        "If the profiler stacks config is set via URL, its checkbox should be disabled."
      );

      Assert.ok(
        Services.prefs.getBoolPref("logging.config.profilerstacks"),
        "The preference for profiler stacks is set initially, as a result of parsing the URL parameter"
      );

      $("#radio-logging-file").click();
      $("#radio-logging-profiler").click();

      Assert.ok(
        $("#with-profiler-stacks-checkbox").disabled,
        "If the profiler stacks config is set via URL, its checkbox should be disabled even after clicking around."
      );
    });
  });
  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: PAGE + "?invalid-param",
    },
    async browser => {
      await SpecialPowers.spawn(browser, [profilerPresetInURL], async () => {
        let $ = content.document.querySelector.bind(content.document);
        Assert.ok(
          !$("#error").hidden,
          "When an invalid URL param is passed in, the page displays a warning."
        );
      });
    }
  );
  clearLoggingPrefs();
});

// A URL can carry both an explicit module list and a logging preset. The
// module list switches the dropdown to "custom", but the preset must still be
// honoured, because the profiler threads to record are taken from it.
add_task(async function testPresetAndModulesInURL() {
  const modules =
    "timestamp,sync,nsHttp:5,nsWebSocket:5,nsSocketTransport:5,nsHostResolver:5";
  const url =
    PAGE +
    "?modules=" +
    encodeURIComponent(modules) +
    "&preset=websocket&output=profiler";

  await BrowserTestUtils.withNewTab(url, async browser => {
    await SpecialPowers.spawn(browser, [modules], async modulesInURL => {
      let $ = content.document.querySelector.bind(content.document);
      Assert.equal(
        content.settings().loggingPreset,
        "websocket",
        "When both modules and a preset are passed via URL params, the preset is kept in the logging manager settings."
      );
      Assert.equal(
        $("#log-modules").value,
        modulesInURL,
        "The explicit module list from the URL params takes precedence over the preset's module list."
      );
    });

    let profilerOpenedPromise = BrowserTestUtils.waitForNewTab(
      gBrowser,
      "https://example.com/",
      false
    );
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      // Override the URL the profiler uses to avoid hitting external
      // resources (and crash).
      await SpecialPowers.pushPrefEnv({
        set: [
          ["devtools.performance.recording.ui-base-url", "https://example.com"],
          ["devtools.performance.recording.ui-base-url-path", "/"],
        ],
      });
      $("#toggle-logging-button").click();
      // Wait for the profiler to start. This can be very slow.
      await content.profilerPromise();
      await Services.profiler.waitOnePeriodicSampling();
      $("#toggle-logging-button").click();
    });
    let tab = await profilerOpenedPromise;
    await BrowserTestUtils.removeTab(tab);
  });

  Assert.equal(
    Services.prefs.getCharPref(
      "devtools.performance.recording.preset.aboutlogging"
    ),
    "networking",
    "The profiler preset associated with the logging preset from the URL params is used."
  );
  const threads = JSON.parse(
    Services.prefs.getCharPref(
      "devtools.performance.recording.threads.aboutlogging"
    )
  );
  for (const thread of ["Socket Thread", "DNS Resolver", "Cache2 I/O"]) {
    Assert.ok(
      threads.includes(thread),
      `The threads of the profiler preset are recorded (${thread}).`
    );
  }
  clearLoggingPrefs();
});

// Test various things related to presets: that it's populated correctly, that
// setting presets work in terms of UI, but also that it sets the logging.*
// prefs correctly.
add_task(async function testAboutLoggingPresets() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      let presetsDropdown = $("#logging-preset-dropdown");
      Assert.equal(
        Object.keys(content.presets()).length,
        presetsDropdown.childNodes.length,
        "Presets populated."
      );

      Assert.equal(presetsDropdown.value, "networking");
      $("#set-log-modules-button").click();
      Assert.ok(
        $("#no-log-modules").hidden && !$("#current-log-modules").hidden,
        "When log modules are set, they are visible."
      );
      var lengthModuleListNetworking = $("#log-modules").value.length;
      var lengthCurrentModuleListNetworking = $("#current-log-modules")
        .innerText.length;
      Assert.notEqual(
        lengthModuleListNetworking,
        0,
        "When setting a profiler preset, the module string is non-empty (input)."
      );
      Assert.notEqual(
        lengthCurrentModuleListNetworking,
        0,
        "When setting a profiler preset, the module string is non-empty (selected modules)."
      );

      // Change preset
      presetsDropdown.value = "media-playback";
      presetsDropdown.dispatchEvent(new content.Event("change"));

      // Check the following after "onchange".
      // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
      await new Promise(resolve => content.setTimeout(resolve, 0));

      Assert.equal(
        presetsDropdown.value,
        "media-playback",
        "Selecting another preset is reflected in the page"
      );
      $("#set-log-modules-button").click();
      Assert.ok(
        $("#no-log-modules").hidden && !$("#current-log-modules").hidden,
        "When other log modules are set, they are still visible"
      );
      Assert.notEqual(
        $("#log-modules").value.length,
        0,
        "When setting a profiler preset, the module string is non-empty (input)."
      );
      Assert.notEqual(
        $("#current-log-modules").innerText.length,
        0,
        "When setting a profiler preset, the module string is non-empty (selected modules)."
      );
      Assert.notEqual(
        $("#log-modules").value.length,
        lengthModuleListNetworking,
        "When setting another profiler preset, the module string changes (input)."
      );
      let currentLogModulesString = $("#current-log-modules").innerText;
      Assert.notEqual(
        currentLogModulesString.length,
        lengthCurrentModuleListNetworking,

        "When setting another profiler preset, the module string changes (selected modules)."
      );

      // After setting some log modules via the preset dropdown, verify
      // that they have been reflected to logging.* preferences.
      var activeLogModules = [];
      let children = Services.prefs.getBranch("logging.").getChildList("");
      for (let pref of children) {
        if (pref.startsWith("config.")) {
          continue;
        }

        try {
          let value = Services.prefs.getIntPref(`logging.${pref}`);
          activeLogModules.push(`${pref}:${value}`);
        } catch (e) {
          console.error(e);
        }
      }
      let mod;
      while ((mod = activeLogModules.pop())) {
        Assert.ok(
          currentLogModulesString.includes(mod),
          `${mod} was effectively set`
        );
      }
    });
  });
  clearLoggingPrefs();
});

// Changing log presets must preserve the user's JavaScript tracing setting.
add_task(async function testPresetPreservesJavascriptTracing() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      const checkbox = content.document.querySelector(
        "#with-javascript-tracing-checkbox"
      );
      const dropdown = content.document.querySelector("#logging-preset-dropdown");
      Assert.ok(!checkbox.checked, "Tracing is initially disabled");
      checkbox.click();
      Assert.ok(Services.prefs.getBoolPref("logging.config.javascriptTracing"));
      for (const preset of ["custom", "networking"]) {
        dropdown.value = preset;
        dropdown.dispatchEvent(new content.Event("change"));
        Assert.equal(
          Services.prefs.getCharPref("logging.config.preset"),
          preset,
          "The preset change was applied"
        );
        Assert.ok(checkbox.checked, "Changing presets preserves tracing");
      }
    });
  });
  clearLoggingPrefs();
});

add_task(async function testPersistedJavascriptTracing() {
  Services.prefs.setBoolPref("logging.config.javascriptTracing", true);
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      Assert.ok(
        content.document.querySelector("#with-javascript-tracing-checkbox")
          .checked,
        "The saved JavaScript tracing setting is reflected at load time"
      );
    });
  });
  clearLoggingPrefs();
});

// Test various things around the profiler stacks feature
add_task(async function testProfilerStacks() {
  // Check the initial state before changing anything.
  Assert.ok(
    !Services.prefs.getBoolPref("logging.config.profilerstacks", false),
    "The preference for profiler stacks isn't set initially"
  );
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      const checkbox = $("#with-profiler-stacks-checkbox");
      Assert.ok(
        !checkbox.checked,
        "The profiler stacks checkbox isn't checked at load time."
      );
      checkbox.checked = true;
      checkbox.dispatchEvent(new content.Event("change"));
      Assert.ok(
        Services.prefs.getBoolPref("logging.config.profilerstacks"),
        "The preference for profiler stacks is now set to true"
      );
      checkbox.checked = false;
      checkbox.dispatchEvent(new content.Event("change"));
      Assert.ok(
        !Services.prefs.getBoolPref("logging.config.profilerstacks"),
        "The preference for profiler stacks is now back to false"
      );

      $("#radio-logging-file").click();
      Assert.ok(
        checkbox.disabled,
        "The profiler stacks checkbox is disabled when the output type is 'file'"
      );
      $("#radio-logging-profiler").click();
      Assert.ok(
        !checkbox.disabled,
        "The profiler stacks checkbox is enabled when the output type is 'profiler'"
      );
    });
  });
  clearLoggingPrefs();
});

// Here we test that starting and stopping log collection to the Firefox
// Profiler opens a new tab. We don't actually check the content of the profile.
add_task(async function testProfilerOpens() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let profilerOpenedPromise = BrowserTestUtils.waitForNewTab(
      gBrowser,
      "https://example.com/",
      false
    );
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      // Override the URL the profiler uses to avoid hitting external
      // resources (and crash).
      await SpecialPowers.pushPrefEnv({
        set: [
          ["devtools.performance.recording.ui-base-url", "https://example.com"],
          ["devtools.performance.recording.ui-base-url-path", "/"],
        ],
      });
      $("#radio-logging-file").click();
      $("#radio-logging-profiler").click();
      $("#logging-preset-dropdown").value = "networking";
      $("#logging-preset-dropdown").dispatchEvent(new content.Event("change"));
      $("#set-log-modules-button").click();
      $("#toggle-logging-button").click();
      // Wait for the profiler to start. This can be very slow.
      await content.profilerPromise();
      await Services.profiler.waitOnePeriodicSampling();
      $("#toggle-logging-button").click();
    });
    let tab = await profilerOpenedPromise;
    await BrowserTestUtils.removeTab(tab);
  });
  clearLoggingPrefs();
});

// Test that starting and stopping log collection via about:logging doesn't
// clobber the recording settings used for normal profiling (the profiler
// popup, about:profiling), since they're stored under different prefs.
add_task(async function testProfilerPrefsIsolation() {
  // Simulate a preset already configured for normal, day to day profiling.
  Services.prefs.setCharPref("devtools.performance.recording.preset", "media");
  Services.prefs.setIntPref("devtools.performance.recording.entries", 12345);

  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let profilerOpenedPromise = BrowserTestUtils.waitForNewTab(
      gBrowser,
      "https://example.com/",
      false
    );
    await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      // Override the URL the profiler uses to avoid hitting external
      // resources (and crash).
      await SpecialPowers.pushPrefEnv({
        set: [
          ["devtools.performance.recording.ui-base-url", "https://example.com"],
          ["devtools.performance.recording.ui-base-url-path", "/"],
        ],
      });
      $("#logging-preset-dropdown").value = "networking";
      $("#logging-preset-dropdown").dispatchEvent(new content.Event("change"));
      $("#set-log-modules-button").click();
      $("#toggle-logging-button").click();
      // Wait for the profiler to start. This can be very slow.
      await content.profilerPromise();
      await Services.profiler.waitOnePeriodicSampling();
      $("#toggle-logging-button").click();
    });
    let tab = await profilerOpenedPromise;
    await BrowserTestUtils.removeTab(tab);
  });

  Assert.equal(
    Services.prefs.getCharPref("devtools.performance.recording.preset"),
    "media",
    "Using about:logging must not change the profiler popup's preset."
  );
  Assert.equal(
    Services.prefs.getIntPref("devtools.performance.recording.entries"),
    12345,
    "Using about:logging must not change the profiler popup's entries pref."
  );
  Assert.equal(
    Services.prefs.getCharPref(
      "devtools.performance.recording.preset.aboutlogging"
    ),
    "networking",
    "about:logging uses its own, separate preset pref."
  );

  Services.prefs.clearUserPref("devtools.performance.recording.preset");
  Services.prefs.clearUserPref("devtools.performance.recording.entries");
  clearLoggingPrefs();
});

// Same test, outputing to a file, with network logging, while opening and
// closing a tab. We only check that the file exists and has a non-zero size.
add_task(async function testLogFileFound() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      // Clear any previous log file.
      let $ = content.document.querySelector.bind(content.document);
      $("#radio-logging-file").click();
      $("#log-file").value = "";
      $("#log-file").dispatchEvent(new content.Event("change"));
      $("#set-log-file-button").click();

      Assert.ok(
        !$("#no-log-file").hidden,
        "When a log file hasn't been set, it's indicated as such."
      );
    });
  });
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let logPath = await SpecialPowers.spawn(browser, [], async () => {
      let $ = content.document.querySelector.bind(content.document);
      $("#radio-logging-file").click();
      // Set the log file (use the default path)
      $("#set-log-file-button").click();
      var logPath = $("#current-log-file").innerText;
      // Set log modules for networking
      $("#logging-preset-dropdown").value = "networking";
      $("#logging-preset-dropdown").dispatchEvent(new content.Event("change"));
      $("#set-log-modules-button").click();
      return logPath;
    });

    // No need to start or stop logging when logging to a file. Just open
    // a tab, any URL will do. Wait for this tab to be loaded so we're sure
    // something (anything) has happened in necko.
    let tab = await BrowserTestUtils.openNewForegroundTab(
      gBrowser,
      "https://example.com",
      true /* waitForLoad */
    );
    await BrowserTestUtils.removeTab(tab);
    let logDirectory = PathUtils.parent(logPath);
    let logBasename = PathUtils.filename(logPath);
    let entries = await IOUtils.getChildren(logDirectory);
    let foundNonEmptyLogFile = false;
    for (let entry of entries) {
      if (entry.includes(logBasename)) {
        info("-- Log file found: " + entry);
        let fileinfo = await IOUtils.stat(entry);
        foundNonEmptyLogFile |= fileinfo.size > 0;
      }
    }
    Assert.ok(foundNonEmptyLogFile, "Found at least one non-empty log file.");
  });
  clearLoggingPrefs();
});

// Roughly test the Android-specific UI
add_task(async function testAndroidUI() {
  await clearUploadedProfilesDB();

  await SpecialPowers.pushPrefEnv({
    set: [
      ["toolkit.aboutLogging.uploadProfileToCloud", true],
      [
        "toolkit.aboutlogging.uploadProfileUrl",
        "https://api.profiler.firefox.com/browser/toolkit/content/tests/browser/browser_about_logging_server.sjs",
      ],
      // The value "2" tells Downloads.getPreferredDownloadsDirectory to use the
      // pref "browser.download.dir" below.
      ["browser.download.folderList", 2],
      // We use a path in the temp directory for the test.
      ["browser.download.dir", Services.dirsvc.get("TmpD", Ci.nsIFile).path],
    ],
  });
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    const document = browser.contentDocument;
    const window = browser.contentWindow;

    const uploadButton = await captureProfile(window);
    const saveButton = document.getElementById("save-button");
    EventUtils.synthesizeMouseAtCenter(saveButton, {}, window);
    const savedText = await waitForVisible(document, "saved-message");

    // Extract the file path from the l10n arguments
    const savedPath = JSON.parse(savedText.getAttribute("data-l10n-args")).path;
    info(`Profile saved to: ${savedPath}`);

    Assert.ok(
      savedPath && !!savedPath.length,
      "Saved path should not be empty"
    );

    const fileinfo = await IOUtils.stat(savedPath);
    Assert.greater(
      fileinfo.size,
      0,
      `The profile has been saved to ${savedPath} and has a positive size.`
    );
    info("Cleaning up the saved file.");
    await IOUtils.remove(savedPath);

    const uploadedUrl = await uploadProfile(window, uploadButton);

    // Test the error case
    info("Test the error case, uploading to a 404");
    await SpecialPowers.pushPrefEnv({
      set: [
        [
          "toolkit.aboutlogging.uploadProfileUrl",
          "https://api.profiler.firefox.com/NONEXISTENT",
        ],
      ],
    });
    EventUtils.synthesizeMouseAtCenter(uploadButton, {}, window);
    await waitForVisible(document, "save-upload-error");
    ok(
      document.getElementById("uploaded-message-container").hidden,
      "A failed upload clears the previous success state"
    );
    const { getAllUploadedProfiles } = ChromeUtils.importESModule(
      "chrome://global/content/aboutLogging/profileStorage.mjs"
    );
    Assert.deepEqual(
      (await getAllUploadedProfiles()).map(profile => profile.profileUrl),
      [uploadedUrl],
      "The failed upload did not add a profile"
    );

    await clearUploadedProfilesDB();
  });
});

add_task(async function testCopyToClipboard() {
  await BrowserTestUtils.withNewTab(
    PAGE,
    async browser => {
      const document = browser.contentDocument;
      const window = browser.contentWindow;
      // Open the menu, click on the item to copy to the clipboard
      var menuButton = document.querySelector("#open-menu-button");
      EventUtils.synthesizeMouseAtCenter(menuButton, {}, window);
      const copyAction = await waitForVisible(document, "copy-as-url");
      EventUtils.synthesizeMouseAtCenter(copyAction, {}, window);
      // In theory, we could wait for the toast, and check that the clipboard
      // has been filled with reasonnable data. In practice the CI machines
      // are too slow and miss the toast, so we're repeatedly checking the
      // content of the clipboard instead.
      var copiedString = await TestUtils.waitForCondition(() => {
        const xferable = Cc[
          "@mozilla.org/widget/transferable;1"
        ].createInstance(Ci.nsITransferable);
        xferable.init(null);
        xferable.addDataFlavor("text/plain");
        Services.clipboard.getData(xferable, Ci.nsIClipboard.kGlobalClipboard);
        let data = {};
        let type = {};
        try {
          xferable.getAnyTransferData(type, data);
          data = data.value.QueryInterface(Ci.nsISupportsString).data;
        } catch {
          data = "";
        }
        if (data.startsWith("about:logging")) {
          return data;
        }
        return false;
      });
      Assert.stringMatches(
        copiedString,
        /^about:logging\?/,
        `about:logging URL copied successfully ${copiedString}`
      );
    },
    "Waiting to have clipboard data"
  );
});

// Test the uploaded profiles functionality.
add_task(async function testUploadedProfilesFeatures() {
  await clearUploadedProfilesDB();

  await SpecialPowers.pushPrefEnv({
    set: [
      ["toolkit.aboutLogging.uploadProfileToCloud", true],
      [
        "toolkit.aboutlogging.uploadProfileUrl",
        "https://api.profiler.firefox.com/browser/toolkit/content/tests/browser/browser_about_logging_server.sjs",
      ],
      [
        "toolkit.aboutlogging.deleteProfileUrl",
        "https://api.profiler.firefox.com/browser/toolkit/content/tests/browser/browser_about_logging_server.sjs?token",
      ],
    ],
  });

  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    const window = browser.contentWindow;

    // Test UI elements presence and initial state
    await SpecialPowers.spawn(browser, [], async () => {
      const $ = content.document.querySelector.bind(content.document);

      await ContentTaskUtils.waitForCondition(
        () => $("#uploaded-profiles-section"),
        "Uploaded profiles section should be present"
      );
      await ContentTaskUtils.waitForCondition(
        () => content.gUploadedProfilesManager,
        "Uploaded profiles manager should be initialized"
      );
      await content.gUploadedProfilesManager.refresh();

      const section = $("#uploaded-profiles-section");
      Assert.ok(section, "Uploaded profiles section should exist");

      // Check that the "no profiles" message is shown initially
      const noProfilesMessage = $("#no-uploaded-profiles");
      Assert.ok(noProfilesMessage, "No profiles message should exist");
      Assert.ok(
        !noProfilesMessage.hidden,
        "No profiles message should be visible initially"
      );

      // Check that the profiles list container exists
      const profilesList = $("#uploaded-profiles-list");
      Assert.ok(profilesList, "Profiles list container should exist");
      Assert.equal(
        profilesList.children.length,
        0,
        "Profiles list should be empty initially"
      );
    });

    const uploadButton = await captureProfile(window);
    const uploadedUrl = await uploadProfile(window, uploadButton);

    const { getAllUploadedProfiles, saveUploadedProfile } =
      ChromeUtils.importESModule(
        "chrome://global/content/aboutLogging/profileStorage.mjs"
      );
    const [uploadedProfile] = await getAllUploadedProfiles();
    Assert.equal(uploadedProfile.profileUrl, uploadedUrl);

    const testProfile = {
      jwtToken: "test.jwt.token",
      profileToken: "test-hash-123",
      profileUrl: "https://profiler.firefox.com/public/test-hash-123",
      // Insert the older profile last so insertion order differs from upload time.
      uploadDate: new Date(uploadedProfile.uploadDate.getTime() - 60000),
      profileName: "Test Profile",
    };

    const profileId = await saveUploadedProfile(testProfile);
    Assert.strictEqual(
      typeof profileId,
      "number",
      "Profile ID should be a number"
    );

    // Test that profiles are displayed and sorted correctly
    await SpecialPowers.spawn(
      browser,
      [uploadedProfile.id, profileId],
      async (newerId, olderId) => {
        await content.gUploadedProfilesManager.refresh();
        const doc = content.document;
        Assert.ok(doc.getElementById("no-uploaded-profiles").hidden);
        const list = doc.getElementById("uploaded-profiles-list");
        Assert.deepEqual(
          Array.from(list.children, item => Number(item.dataset.profileId)),
          [newerId, olderId],
          "Profiles are listed by upload time, newest first"
        );
      }
    );

    // Test actual deletion by clicking the delete button and handling the confirmation prompt
    info("Testing profile deletion with confirmation prompt");

    // Set up prompt handling for the confirmation dialog
    // Services.prompt.confirm from content creates a window modal prompt
    const promptPromise = PromptTestUtils.handleNextPrompt(
      browser,
      { modalType: Services.prompt.MODAL_TYPE_WINDOW },
      { buttonNumClick: 0 } // 0 = OK/Yes, 1 = Cancel/No
    );

    // Click the delete button to trigger the confirmation prompt
    await SpecialPowers.spawn(browser, [], async () => {
      const $ = content.document.querySelector.bind(content.document);
      const profileItems = Array.from($("#uploaded-profiles-list").children);
      const deleteButton = profileItems[0].querySelector(
        ".delete-profile-button"
      );
      deleteButton.click();
    });

    // Wait for the prompt to be handled
    await promptPromise;

    await SpecialPowers.spawn(browser, [profileId], async remainingId => {
      const list = content.document.getElementById("uploaded-profiles-list");
      await ContentTaskUtils.waitForCondition(
        () => list.children.length == 1,
        "The list updates after deletion"
      );
      Assert.equal(
        Number(list.firstElementChild.dataset.profileId),
        remainingId,
        "Only the older profile remains"
      );
    });
    Assert.deepEqual(
      (await getAllUploadedProfiles()).map(profile => profile.id),
      [profileId],
      "The deleted profile was also removed from storage"
    );

    await clearUploadedProfilesDB();
  });
});
