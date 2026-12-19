/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

registerCleanupFunction(() => CustomizableUI.reset());

add_task(async function reset_restores_the_default_sidebar_button() {
  CustomizableUI.reset();
  Assert.equal(
    CustomizableUI.getPlacementOfWidget("sidebar-button").area,
    CustomizableUI.AREA_NAVBAR,
    "The sidebar widget belongs to the default toolbar"
  );
  CustomizableUI.removeWidgetFromArea("sidebar-button");
  Assert.equal(CustomizableUI.getPlacementOfWidget("sidebar-button"), null);
  CustomizableUI.reset();
  Assert.equal(
    CustomizableUI.getPlacementOfWidget("sidebar-button").area,
    CustomizableUI.AREA_NAVBAR,
    "Reset restores the removed default widget"
  );
});
