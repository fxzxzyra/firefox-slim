/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { Subprocess } = ChromeUtils.importESModule(
  "resource://gre/modules/Subprocess.sys.mjs"
);

add_task(async function test_standalone_xpcshell_paths() {
  const command = Services.dirsvc.get("XREExeF", Ci.nsIFile).path;
  const embedded = Services.appinfo instanceof Ci.nsIXULAppInfo;
  const runtime = Services.dirsvc.get("GreBinD", Ci.nsIFile).path;
  const resources = Services.dirsvc.get("XREAppResources", Ci.nsIFile).path;
  const chrome = Services.dirsvc.get("AChrom", Ci.nsIFile).path;
  const appDirectory = PathUtils.join(do_get_tempdir().path, "startup-app");
  const preferences = PathUtils.join(appDirectory, "defaults", "preferences");
  await IOUtils.makeDirectory(preferences, { createAncestors: true });
  await IOUtils.writeUTF8(
    PathUtils.join(preferences, "startup.js"),
    'pref("test.xpcshell.explicitAppDirectory", true);'
  );
  registerCleanupFunction(() =>
    IOUtils.remove(appDirectory, { recursive: true })
  );

  const developerObject = PathUtils.join(do_get_tempdir().path, "startup-obj");
  const developerResources = PathUtils.join(developerObject, "dist", "bin");
  await IOUtils.makeDirectory(developerResources, { createAncestors: true });
  registerCleanupFunction(() =>
    IOUtils.remove(developerObject, { recursive: true })
  );
  const resourceEntries = (await IOUtils.getChildren(resources)).filter(
    entry => PathUtils.filename(entry) !== "defaults"
  );
  if (resourceEntries.length) {
    const link = await Subprocess.call({
      stderr: "pipe",
      command: await Subprocess.pathSearch("ln"),
      arguments: ["-s", "--", ...resourceEntries, developerResources],
    });
    const [linkError, linkResult] = await Promise.all([
      link.stderr.readString(),
      link.wait(),
    ]);
    Assert.equal(linkResult.exitCode, 0, linkError);
  }
  const defaultPreferences = PathUtils.join(
    developerResources,
    "defaults",
    "preferences"
  );
  await IOUtils.makeDirectory(defaultPreferences, { createAncestors: true });
  await IOUtils.writeUTF8(
    PathUtils.join(defaultPreferences, "startup.js"),
    'pref("test.xpcshell.defaultAppDirectory", true);',
    { mode: "create" }
  );

  const script = `
    const properties = Components.classes[
      "@mozilla.org/file/directory_service;1"
    ].getService(Components.interfaces.nsIProperties);
    const report = {};
    for (const name of [
      "GreD", "GreBinD", "XREAddonAppDir", "XREAppResources", "PrfDef"
    ]) {
      report[name] = properties.get(name, Components.interfaces.nsIFile).path;
    }
    report.chrome = [];
    const directories = properties.get(
      "ChromeML", Components.interfaces.nsISimpleEnumerator
    );
    while (directories.hasMoreElements()) {
      report.chrome.push(
        directories.getNext().QueryInterface(Components.interfaces.nsIFile).path
      );
    }
    report.crashReporterEnabled = Components.classes[
      "@mozilla.org/xre/app-info;1"
    ].getService(Components.interfaces.nsICrashReporter).crashReporterEnabled;
    const prefs = Components.classes[
      "@mozilla.org/preferences-service;1"
    ].getService(Components.interfaces.nsIPrefBranch);
    report.applicationPreference = prefs.getBoolPref(
      "test.xpcshell.explicitAppDirectory", false
    );
    report.defaultApplicationPreference = prefs.getBoolPref(
      "test.xpcshell.defaultAppDirectory", false
    );
    print("XPCSHELL_PATHS=" + JSON.stringify(report));
  `;

  const cases = [];
  for (const enabled of [false, true]) {
    for (const explicitGRE of [false, true]) {
      cases.push({ enabled, explicitGRE, explicitApp: false });
    }
  }
  cases.push({ enabled: true, explicitGRE: true, explicitApp: true });

  for (const explicitApp of [false, true]) {
    cases.push({
      enabled: false,
      explicitGRE: true,
      explicitApp,
      developerDirectory: true,
    });
  }

  for (const {
    enabled,
    explicitGRE,
    explicitApp,
    developerDirectory = false,
  } of cases) {
    const args = explicitGRE ? ["-g", runtime] : [];
    if (explicitApp) {
      args.push("-a", appDirectory);
    }
    if (embedded) {
      args.unshift("--xpcshell");
    }
    const environment = {
      ...Subprocess.getEnvironment(),
      MOZ_CRASHREPORTER: enabled ? "1" : "",
      MOZ_CRASHREPORTER_NO_REPORT: "1",
    };
    if (developerDirectory) {
      environment.MOZ_DEVELOPER_OBJ_DIR = developerObject;
    }
    const selectedResources = developerDirectory
      ? developerResources
      : resources;
    const child = await Subprocess.call({
      stderr: "pipe",
      command,
      arguments: [...args, "-e", script],
      workdir: do_get_tempdir().path,
      environment,
    });
    const [stdout, stderr, result] = await Promise.all([
      child.stdout.readString(),
      child.stderr.readString(),
      child.wait(),
    ]);
    Assert.equal(result.exitCode, 0, stderr);
    const reports = stdout
      .split("\n")
      .filter(line => line.startsWith("XPCSHELL_PATHS="));
    Assert.equal(reports.length, 1, stdout);
    const report = JSON.parse(reports[0].slice("XPCSHELL_PATHS=".length));
    Assert.equal(report.crashReporterEnabled, enabled);
    Assert.equal(report.GreD, runtime);
    Assert.equal(report.GreBinD, runtime);
    Assert.equal(report.XREAddonAppDir, runtime);
    Assert.equal(report.XREAppResources, selectedResources);
    Assert.equal(
      report.PrfDef,
      PathUtils.join(selectedResources, "defaults", "pref")
    );
    Assert.deepEqual(report.chrome, [
      developerDirectory
        ? PathUtils.join(selectedResources, "browser", "chrome")
        : chrome,
    ]);
    Assert.equal(report.applicationPreference, explicitApp);
    Assert.equal(
      report.defaultApplicationPreference,
      developerDirectory && !explicitApp
    );
  }
});
