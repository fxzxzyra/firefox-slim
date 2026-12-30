/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/**
 * Test that date picker opens with showPicker.
 */
add_task(async function test_datepicker_showPicker() {
  await helper.openPicker(
    "data:text/html, <input type='date'>",
    false,
    "showPicker"
  );

  Assert.equal(
    helper.getElement(DAY_TODAY).tabIndex,
    0,
    "Today is in the focus order when no date is selected"
  );
  await helper.tearDown();
});

/**
 * Test that date picker opens with showPicker and the explicit value.
 */
add_task(async function test_datepicker_showPicker_value() {
  await helper.openPicker(
    "data:text/html, <input type='date' value='2012-10-15'>",
    false,
    "showPicker"
  );

  Assert.equal(helper.getElement(DAY_SELECTED), getDayEl(15));
  const changed = helper.promiseChange();
  helper.click(getDayEl(16));
  await changed;
  await SpecialPowers.spawn(helper.tab.linkedBrowser, [], () => {
    Assert.equal(content.document.querySelector("input").value, "2012-10-16");
  });
  await helper.tearDown();
});

add_task(async function test_showPicker_after_type_change() {
  await helper.openPicker(
    "data:text/html,<input type=date><input type=date value=2024-02-29>"
  );
  const browser = helper.tab.linkedBrowser;
  await SpecialPowers.spawn(browser, [], () => {
    content.document.querySelector("input").type = "text";
  });
  await helper.closePicker();

  const shown = helper.waitForPickerReady();
  await SpecialPowers.spawn(browser, [], () => {
    content.document.notifyUserGestureActivation();
    content.document.querySelector("input[type=date]").showPicker();
  });
  await shown;
  Assert.equal(helper.getElement(DAY_SELECTED).tabIndex, 0);
  await helper.tearDown();
});
