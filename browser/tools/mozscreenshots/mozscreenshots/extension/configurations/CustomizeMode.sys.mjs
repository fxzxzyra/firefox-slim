/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BrowserTestUtils } from "resource://testing-common/BrowserTestUtils.sys.mjs";

export var CustomizeMode = {
  configurations: {
    notCustomizing: {
      selectors: ["#navigator-toolbox"],
      applyConfig: () => setCustomizing(false),
    },

    customizing: {
      selectors: ["#navigator-toolbox", "#customization-container"],
      applyConfig: () => setCustomizing(true),
    },
  },
};

async function setCustomizing(enabled) {
  const win = Services.wm.getMostRecentWindow("navigator:browser");
  if (win.document.documentElement.hasAttribute("customizing") === enabled) {
    return;
  }

  const ready = BrowserTestUtils.waitForEvent(
    win.gNavToolbox,
    enabled ? "customizationready" : "aftercustomization"
  );
  if (enabled) {
    win.gCustomizeMode.enter();
  } else {
    win.gCustomizeMode.exit();
  }
  await ready;
}
