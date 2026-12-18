/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#filter substitution;

// These preferences override override browser/-specific preferences in
// `firefox.js`.  Use `backgroundtasks.js` to override general Gecko preferences
// in `greprefs.js`.

/* global pref */

// Use a separate Nimbus application ID from regular Firefox Desktop.
// This prevents enrolling in regular desktop experiments.
pref("nimbus.appId", "firefox-desktop-background-task");

#if defined(ENABLE_TESTS)
  // Test prefs to verify background tasks override browser prefs correctly.
  pref("toolkit.backgroundtasks.tests.browserPrefsOverriden", 26);
#endif
