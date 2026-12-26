/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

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
