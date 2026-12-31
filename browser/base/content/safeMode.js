/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const appStartup = Services.startup;

const { ResetProfile } = ChromeUtils.importESModule(
  "resource://gre/modules/ResetProfile.sys.mjs"
);

function showResetDialog() {
  // Prompt the user to confirm the reset.
  let retVals = {
    reset: false,
  };
  window.openDialog(
    "chrome://global/content/resetProfile.xhtml",
    null,
    "chrome,modal,centerscreen,titlebar,dialog=yes",
    retVals
  );
  if (!retVals.reset) {
    return;
  }

  ResetProfile.doReset();
}

function onCancel() {
  appStartup.quit(appStartup.eForceQuit);
}

window.addEventListener("load", () => {
  const automatic = appStartup.automaticSafeModeNecessary;
  const canReset = ResetProfile.resetSupported();
  if (automatic) {
    document.getElementById("autoSafeMode").hidden = false;
    document.getElementById("safeMode").hidden = true;
    document.getElementById("resetProfile").hidden = !canReset;
  } else {
    document.getElementById("resetProfileInstead").hidden = !canReset;
  }
  document.addEventListener("dialogcancel", onCancel);
  if (canReset) {
    document.addEventListener("dialogextra1", showResetDialog);
  } else {
    document.getElementById("safeModeDialog").getButton("extra1").hidden = true;
  }
});
