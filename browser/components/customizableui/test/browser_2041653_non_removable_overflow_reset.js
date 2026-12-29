/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// A non-removable XUL widget in the overflow list still belongs to its toolbar.
add_task(async function test_non_removable_overflow_reset() {
  const area = CustomizableUI.AREA_NAVBAR;
  const navbar = document.getElementById(area);
  const button = document.getElementById("forward-button");
  const defaults = CustomizableUI.getDefaultPlacementsForArea(area);

  // Allow the non-removable navigation button to overflow for this test.
  button.removeAttribute("overflows");
  const width = ensureToolbarOverflow(window, false);
  try {
    await TestUtils.waitForCondition(
      () => navbar.overflowable.isInOverflowList(button),
      "Wait for the forward button to overflow"
    );
    is(
      CustomizableUI.getPlacementOfWidget(button.id)?.area,
      area,
      "The overflowed button belongs to the navigation toolbar"
    );

    await resetCustomization();

    const placement = CustomizableUI.getPlacementOfWidget(button.id);
    is(placement?.area, area, "Reset keeps the button on the toolbar");
    is(
      placement?.position,
      defaults.indexOf(button.id),
      "Reset restores the default position"
    );
  } finally {
    button.setAttribute("overflows", "false");
    unensureToolbarOverflow(window, width);
    await TestUtils.waitForCondition(
      () => !navbar.overflowable.isInOverflowList(button),
      "Wait for the forward button to return to the toolbar"
    );
  }
});
