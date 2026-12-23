/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { updateAppInfo } = ChromeUtils.importESModule(
  "resource://testing-common/AppInfo.sys.mjs"
);
const { EnterprisePolicyTesting } = ChromeUtils.importESModule(
  "resource://testing-common/EnterprisePolicyTesting.sys.mjs"
);
const { setupPolicyEngineWithJson } = EnterprisePolicyTesting;
EnterprisePolicyTesting.pathResolver = path => do_get_file(path).path;

updateAppInfo({
  name: "XPCShell",
  ID: "xpcshell@tests.mozilla.org",
  version: "48",
  platformVersion: "48",
});

const systemConfigDir = do_get_profile().clone();
systemConfigDir.append("policies-system");
systemConfigDir.createUnique(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
const originalSystemConfigDir = Services.dirsvc.get("SysConfD", Ci.nsIFile);
Services.dirsvc.undefine("SysConfD");
Services.dirsvc.set("SysConfD", systemConfigDir);
registerCleanupFunction(() => {
  Services.dirsvc.undefine("SysConfD");
  Services.dirsvc.set("SysConfD", originalSystemConfigDir);
  systemConfigDir.remove(true);
});

// This initializes the policy engine for xpcshell tests
let policies = Cc["@mozilla.org/enterprisepolicies;1"].getService(
  Ci.nsIObserver
);
policies.observe(null, "policies-startup", null);
