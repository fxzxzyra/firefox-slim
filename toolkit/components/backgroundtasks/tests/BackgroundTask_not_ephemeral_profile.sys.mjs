/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export async function runBackgroundTask(commandLine) {
  const pref = "test.backgroundtask.persistentValue";
  const previous = Services.prefs.getIntPref(pref, 0);
  Services.prefs.setIntPref(pref, Number(commandLine.getArgument(0)));
  return previous;
}
