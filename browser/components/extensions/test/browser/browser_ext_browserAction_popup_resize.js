"use strict";

loadTestSubscript("head_browserAction.js");

add_task(async function testBrowserActionViewportStandards() {
  await testPopupSize(true);
});

add_task(async function testBrowserActionViewportQuirks() {
  await testPopupSize(false);
});
