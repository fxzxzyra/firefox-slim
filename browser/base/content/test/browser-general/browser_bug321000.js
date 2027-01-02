/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const kTestString = "  hello hello  \n  world\nworld  ";

// Test for bug 23485 and bug 321000.
add_task(async function test_multiline_paste() {
  let cbHelper = Cc["@mozilla.org/widget/clipboardhelper;1"].getService(
    Ci.nsIClipboardHelper
  );

  // Setting the clipboard value is an async OS operation, so we need to poll
  // the clipboard for valid data before going on.
  await SimpleTest.promiseClipboardChange(kTestString, () => {
    cbHelper.copyString(kTestString);
  });

  await SimpleTest.promiseFocus(window);
  gURLBar.select();
  // Pasting is async because the Accel+V codepath ends up going through
  // nsDocumentViewer::FireClipboardEvent.
  let input = BrowserTestUtils.waitForEvent(gURLBar.inputField, "input");
  EventUtils.synthesizeKey("v", { accelKey: true });
  await input;
  is(
    gURLBar.value,
    kTestString.replace(/\s*\n\s*/g, ""),
    "Urlbar strips newlines and surrounding whitespace"
  );
  gURLBar.handleRevert();
});
