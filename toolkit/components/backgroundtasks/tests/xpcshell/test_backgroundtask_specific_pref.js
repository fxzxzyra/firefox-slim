/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

add_task(async function test_gecko_defaults_in_background_task() {
  const defaults = Services.prefs.getDefaultBranch("");
  Assert.ok(defaults.getBoolPref("browser.cache.disk.enable"));
  Assert.ok(!defaults.getBoolPref("network.cookie.noPersistentStorage"));

  const connections = "network.http.max-persistent-connections-per-server";
  const exitCode = await do_backgroundtask("backgroundtask_specific_pref", {
    extraArgs: [
      JSON.stringify({
        [connections]: defaults.getIntPref(connections),
        "browser.cache.disk.enable": false,
        "network.cookie.noPersistentStorage": true,
      }),
    ],
  });
  Assert.equal(
    exitCode,
    0,
    "The task inherits network settings but avoids disk cache and persistent cookies"
  );
});
