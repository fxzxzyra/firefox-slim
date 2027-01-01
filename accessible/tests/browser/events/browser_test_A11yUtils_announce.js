/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

/* import-globals-from ../../mochitest/role.js */
loadScripts({ name: "role.js", dir: MOCHITESTS_DIR });

// Check that the browser A11yUtils.announce() function works correctly.
// Note that this does not use mozilla::a11y::Accessible::Announce and a11y
// announcement events, as these aren't yet supported on desktop.
async function runTests() {
  const alert = document.getElementById("a11y-announcement");
  for (const message of ["first", "first", "second"]) {
    let alerted = waitForEvent(EVENT_ALERT, alert);
    A11yUtils.announce(message);
    let { accessible } = await alerted;
    is(accessible.role, ROLE_ALERT);
    ok(!accessible.name);
    is(accessible.childCount, 1);
    is(accessible.firstChild.name, message);
  }
}

addAccessibleTask(``, runTests);
