/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test_browser_defaults_in_background_task() {
  const defaults = Services.prefs.getDefaultBranch("");
  const taskAppId = "firefox-desktop-background-task";
  Assert.notEqual(defaults.getStringPref("nimbus.appId", ""), taskAppId);

  const exitCode = await do_backgroundtask("backgroundtask_specific_pref", {
    extraArgs: [
      JSON.stringify({
        "browser.startup.page": defaults.getIntPref("browser.startup.page"),
        "nimbus.appId": taskAppId,
      }),
    ],
  });
  Assert.equal(
    exitCode,
    0,
    "The task inherits browser defaults but uses its own experiment ID"
  );
});
