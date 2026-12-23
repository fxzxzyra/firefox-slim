/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { Subprocess } = ChromeUtils.importESModule(
  "resource://gre/modules/Subprocess.sys.mjs"
);

add_task(async function test_standalone_xpcshell_paths() {
  const command = Services.dirsvc.get("XREExeF", Ci.nsIFile).path;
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
    report.applicationPreference = Components.classes[
      "@mozilla.org/preferences-service;1"
    ].getService(Components.interfaces.nsIPrefBranch).getBoolPref(
      "test.xpcshell.explicitAppDirectory", false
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

  for (const { enabled, explicitGRE, explicitApp } of cases) {
    const args = explicitGRE ? ["-g", runtime] : [];
    if (explicitApp) {
      args.push("-a", appDirectory);
    }
    const child = await Subprocess.call({
      command,
      arguments: [...args, "-e", script],
      workdir: do_get_tempdir().path,
      environment: {
        ...Subprocess.getEnvironment(),
        MOZ_CRASHREPORTER: enabled ? "1" : "",
        MOZ_CRASHREPORTER_NO_REPORT: "1",
      },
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
    Assert.equal(report.XREAppResources, resources);
    Assert.equal(report.PrfDef, PathUtils.join(resources, "defaults", "pref"));
    Assert.deepEqual(report.chrome, [chrome]);
    Assert.equal(report.applicationPreference, explicitApp);
  }
});
