/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Assert } from "resource://testing-common/Assert.sys.mjs";

export async function runBackgroundTask(commandLine) {
  const defaults = Services.prefs.getDefaultBranch("");
  const expected = JSON.parse(commandLine.getArgument(0));
  for (const [name, value] of Object.entries(expected)) {
    if (typeof value === "boolean") {
      Assert.strictEqual(defaults.getBoolPref(name), value, name);
    } else if (typeof value === "number") {
      Assert.strictEqual(defaults.getIntPref(name), value, name);
    } else {
      Assert.strictEqual(defaults.getStringPref(name), value, name);
    }
  }
  return 0;
}
