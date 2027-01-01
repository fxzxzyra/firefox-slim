/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const EXAMPLE_PARENT_ROOT = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.net"
);
const EXAMPLE_FRAME_ROOT = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.org"
);

const FRAMEBUSTING_PARENT_URL =
  EXAMPLE_PARENT_ROOT + "framebusting_intervention_parent.html";
const FRAMEBUSTING_FRAME_URL =
  EXAMPLE_FRAME_ROOT + "framebusting_intervention_frame.html";

const { PermissionTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PermissionTestUtils.sys.mjs"
);

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["dom.disable_open_during_load", true],
      ["privacy.popups.showBrowserMessage", true],
      ["dom.security.framebusting_intervention.enabled", true],
      ["dom.disable_open_click_delay", 0],
    ],
  });
});

async function triggerFramebusting(browser, attrs = {}, params = {}) {
  const url = new URL(FRAMEBUSTING_FRAME_URL);
  for (const name in params) {
    url.searchParams.append(name, params[name]);
  }

  info("Loading framebusting frame page...");
  await SpecialPowers.spawn(browser, [url.href, attrs], (src, attributes) => {
    const iframe = content.document.createElement("iframe");
    for (const name in attributes) {
      iframe.setAttribute(name, attributes[name]);
    }
    iframe.src = src;
    content.document.body.appendChild(iframe);
  });
}

function waitForRedirect(browser) {
  return BrowserTestUtils.browserLoaded(browser, false, FRAMEBUSTING_FRAME_URL);
}

function checkNoPopupPermission() {
  is(
    PermissionTestUtils.testPermission(FRAMEBUSTING_PARENT_URL, "popup"),
    Services.perms.UNKNOWN_ACTION,
    "Following one redirect does not grant permission to the site"
  );
}
