/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

let gParams;

function init() {
  // Return the user's downgradeUIChoice in integer slot 0.
  gParams = window.arguments[0].QueryInterface(Ci.nsIDialogParamBlock);

  document.addEventListener("dialogextra1", createProfile);
  document.addEventListener("dialogaccept", quit);
  document.addEventListener("dialogcancel", quit);
}

function quit() {
  gParams.SetInt(0, Ci.nsIToolkitProfileService.quit);
}

function createProfile() {
  gParams.SetInt(0, Ci.nsIToolkitProfileService.createNewProfile);
  window.close();
}

window.addEventListener("load", () => init());
