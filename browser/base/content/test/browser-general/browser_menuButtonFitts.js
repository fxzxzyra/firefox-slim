/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

add_task(async function test_clicking_hamburger_edge_fitts() {
  let shown = promisePopupShown(PanelUI.panel);
  await clickNavBarEdge("end");
  await shown;
  let hidden = promisePopupHidden(PanelUI.panel);
  PanelUI.hide();
  await hidden;
});
