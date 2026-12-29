/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function test_mozicon_file() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "file:///tmp/" },
    async browser => {
      is(browser.remoteType, "file", "Icons are requested by a file process");
      await SpecialPowers.spawn(browser, [], async () => {
        const size = 128;
        for (const ext of ["txt", "exe", "non-existent-bidule"]) {
          const icon = content.document.createElement("img");
          icon.src = `moz-icon://.${ext}?size=${size}`;
          await icon.decode();
          is(icon.naturalWidth, size, `Width of the ${ext} icon`);
          is(icon.naturalHeight, size, `Height of the ${ext} icon`);
        }
      });
    }
  );
});
