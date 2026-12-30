/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export class MainProcessSingleton {
  QueryInterface = ChromeUtils.generateQI(["nsIObserver"]);

  observe(subject, topic) {
    if (topic != "app-startup") {
      return;
    }

    // Import for its observer registrations.
    ChromeUtils.importESModule(
      "resource://gre/modules/CustomElementsListener.sys.mjs"
    );
    Services.ppmm.loadProcessScript(
      "chrome://global/content/process-content.js",
      true
    );
  }
}
