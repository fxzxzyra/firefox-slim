/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Test for abandonment telemetry for tips using Glean.

add_task(async function mouse_down_without_tip() {
  await doTest(async browser => {
    // We intentionally turn off this a11y check, because the following click
    // is sent to test the telemetry behavior using an alternative way of the
    // urlbar dismissal, where other ways are accessible, therefore this test
    // can be ignored.
    AccessibilityUtils.setEnv({
      mustHaveAccessibleRule: false,
    });
    EventUtils.synthesizeMouseAtCenter(browser, {});
    AccessibilityUtils.resetEnv();

    await assertAbandonmentTelemetry([]);
  });
});
