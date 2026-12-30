/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CrashMonitor as Monitor } from "resource://gre/modules/CrashMonitor.sys.mjs";

export class CrashMonitor {
  QueryInterface = ChromeUtils.generateQI(["nsIObserver"]);

  observe(subject, topic) {
    if (topic == "profile-after-change") {
      Monitor.init();
    }
  }
}
