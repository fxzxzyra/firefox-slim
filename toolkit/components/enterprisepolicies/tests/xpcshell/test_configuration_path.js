/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);
const { PoliciesPrefTracker } = ChromeUtils.importESModule(
  "resource://testing-common/EnterprisePolicyTesting.sys.mjs"
);

add_task(
  {
    skip_if: () =>
      AppConstants.NIGHTLY_BUILD || !AppConstants.MOZ_SYSTEM_POLICIES,
  },
  async function test_system_configuration_path() {
    const pref = "browser.downstream.policyPathTest";
    const policy = value => ({
      policies: {
        Preferences: { [pref]: { Value: value, Status: "locked" } },
      },
    });
    PoliciesPrefTracker.start();
    registerCleanupFunction(() => PoliciesPrefTracker.stop());

    const configPath = PathUtils.join(
      systemConfigDir.path,
      "policies",
      "policies.json"
    );
    await IOUtils.makeDirectory(PathUtils.parent(configPath));
    await IOUtils.writeJSON(configPath, policy("system"));
    await setupPolicyEngineWithJson(policy("alternate"));
    equal(Services.prefs.getStringPref(pref), "system");
    ok(Services.prefs.prefIsLocked(pref));

    const distribution = do_get_profile().clone();
    distribution.append("policy-distribution");
    distribution.createUnique(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
    const originalDistribution = Services.dirsvc.get("XREAppDist", Ci.nsIFile);
    Services.dirsvc.undefine("XREAppDist");
    Services.dirsvc.set("XREAppDist", distribution);
    registerCleanupFunction(() => {
      Services.dirsvc.undefine("XREAppDist");
      Services.dirsvc.set("XREAppDist", originalDistribution);
      distribution.remove(true);
    });
    await IOUtils.writeJSON(
      PathUtils.join(distribution.path, "policies.json"),
      policy("distribution")
    );
    await IOUtils.remove(configPath);
    await setupPolicyEngineWithJson(policy("alternate"));
    equal(Services.prefs.getStringPref(pref), "alternate");

    await setupPolicyEngineWithJson("");
    equal(Services.policies.status, Ci.nsIEnterprisePolicies.INACTIVE);
    equal(Services.prefs.getPrefType(pref), Ci.nsIPrefBranch.PREF_INVALID);
  }
);
