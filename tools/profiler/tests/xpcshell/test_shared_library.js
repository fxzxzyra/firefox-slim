/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function run_test() {
  var libs = Services.profiler.sharedLibraries;

  Assert.equal(typeof libs, "object");
  Assert.ok(Array.isArray(libs));
  Assert.greaterOrEqual(libs.length, 1);
  Assert.equal(typeof libs[0], "object");
  Assert.equal(typeof libs[0].name, "string");
  Assert.equal(typeof libs[0].path, "string");
  Assert.equal(typeof libs[0].start, "number");
  Assert.equal(typeof libs[0].end, "number");
  for (const lib of libs) {
    Assert.equal(lib.debugName, lib.name);
    Assert.equal(lib.debugPath, lib.path);
    Assert.equal(lib.arch, "");
    Assert.less(lib.start, lib.end, `${lib.name} has a non-empty load range`);
  }

  // Check libxul and make sure that it has valid breakpadId and codeId strings.
  const libxul = libs.find(lib => lib.name === "libxul.so");
  Assert.equal(typeof libxul, "object");
  Assert.ok(typeof libxul.breakpadId === "string" && libxul.breakpadId !== "");
  Assert.ok(typeof libxul.codeId === "string" && libxul.codeId !== "");

  // The main executable needs a name and path for symbolication; the dynamic
  // loader reports it without a name.
  const exeFile = Services.dirsvc.get("XREExeF", Ci.nsIFile);
  const exeLib = libs.find(lib => lib.name === exeFile.leafName);
  Assert.ok(exeLib, `${exeFile.leafName} should be in the library list`);
  Assert.notEqual(exeLib.path, "", "the main executable should have a path");
}
