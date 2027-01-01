/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */
"use strict";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      // Extend clickjacking delay for test because timer expiry can happen before we
      // check the toggle is disabled (especially in chaos mode).
      [SEC_DELAY_PREF, 1000],
      [TRACKING_PREF, true],
      [SMARTBLOCK_EMBEDS_ENABLED_PREF, true],
    ],
  });

  await UrlClassifierTestUtils.addTestTrackers();
  await generateTestShims();

  registerCleanupFunction(() => {
    UrlClassifierTestUtils.cleanupTestTrackers();
  });

  Services.fog.testResetFOG();
});

function waitForTrustPanelEvent(type) {
  return BrowserTestUtils.waitForEvent(
    window,
    type,
    true,
    event => event.target.id == "trustpanel-popup"
  );
}

async function clickOnPagePlaceholder(tab) {
  const shown = waitForTrustPanelEvent("popupshown");

  await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
    // Check that the "embed" was replaced with a placeholder
    let placeholder = content.document.querySelector(
      ".shimmed-embedded-content"
    );
    ok(placeholder, "Embed is replaced with a placeholder");

    // Get the button element from the placeholder
    let shadowRoot = placeholder.openOrClosedShadowRoot;
    ok(shadowRoot, "Shadow root exists");

    // Check that all elements are present
    let placeholderButton = shadowRoot.querySelector(
      "#smartblock-placeholder-button"
    );
    ok(placeholderButton, "Placeholder button exists");

    let placeholderTitle = shadowRoot.querySelector(
      "#smartblock-placeholder-title"
    );
    ok(placeholderTitle, "Placeholder title exists");

    let placeholderLabel = shadowRoot.querySelector(
      "#smartblock-placeholder-desc"
    );
    ok(placeholderLabel, "Placeholder description exists");

    let placeholderImage = shadowRoot.querySelector(
      "#smartblock-placeholder-image"
    );
    ok(placeholderImage, "Placeholder image exists");

    // Click button to open protections panel
    EventUtils.synthesizeMouseAtCenter(placeholderButton, {}, content);
  });

  await shown;
}

async function unblockEmbedAndCheckRestoration(tab, toggle) {
  ok(BrowserTestUtils.isVisible(toggle), "The unblock toggle is visible");
  ok(!toggle.pressed, "The embed starts blocked");
  ok(toggle.disabled, "The initial clickjacking delay prevents interaction");
  await TestUtils.waitForCondition(
    () => !toggle.disabled,
    "Waiting for the unblock toggle to become enabled"
  );

  const loaded = BrowserTestUtils.waitForContentEvent(
    tab.linkedBrowser,
    "testEmbedScriptFinished",
    false,
    null,
    true
  );
  EventUtils.synthesizeMouseAtCenter(toggle.buttonEl, {});
  await loaded;
  ok(toggle.pressed, "The toggle reflects the unblocked state");

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    const doc = content.document;
    ok(doc.querySelector(".loaded-embed-content"), "The original embed loaded");
    ok(
      !doc.querySelector(".broken-embed-content"),
      "The original fallback is gone"
    );
    ok(
      !doc.querySelector(".shimmed-embedded-content"),
      "The placeholder was removed"
    );
  });
}

add_task(async function test_smartblock_embed_replaced() {
  // Open a site with a test "embed"
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    waitForLoad: true,
  });

  await loadSmartblockPageOnTab(tab);
  await clickOnPagePlaceholder(tab);

  // Check telemetry is triggered
  await TestUtils.waitForCondition(
    () => Glean.trustpanel.opened.testGetValue(),
    "Waiting for the open to be recorded"
  );
  let trustPanelOpenEvents = Glean.trustpanel.opened.testGetValue();
  is(
    trustPanelOpenEvents.length,
    1,
    "Trust panel open telemetry has correct number of events"
  );
  is(
    trustPanelOpenEvents[0].extra.opening_reason,
    "embedPlaceholderButton",
    "Trust panel open telemetry has correct opening reason"
  );
  is(
    trustPanelOpenEvents[0].extra.smartblock_embed_toggles_shown,
    "true",
    "Trust panel open telemetry has correct toggles shown value"
  );

  // Check smartblock section is unhidden
  ok(
    BrowserTestUtils.isVisible(
      tab.ownerDocument.getElementById("trustpanel-smartblock-toggle-container")
    ),
    "Smartblock section is visible"
  );

  function getEmbedToggle() {
    const toggles = tab.ownerDocument.querySelectorAll(
      "#trustpanel-smartblock-toggle-container moz-toggle"
    );
    is(toggles.length, 1, "The embed has a single toggle");
    return toggles[0];
  }
  let blockedEmbedToggle = getEmbedToggle();
  await unblockEmbedAndCheckRestoration(tab, blockedEmbedToggle);

  // Check toggle telemetry is triggered
  let smartblockToggledEvents =
    Glean.trustpanel.smartblockToggled.testGetValue();
  is(
    smartblockToggledEvents.length,
    1,
    "Smartblock toggle telemetry has correct number of events"
  );
  is(
    smartblockToggledEvents[0].extra.is_block,
    "false",
    "Smartblock toggle telemetry has correct is_block value"
  );
  is(
    smartblockToggledEvents[0].extra.shim_id,
    "EmbedTestShim",
    "Smartblock toggle telemetry has correct shim id"
  );
  is(
    smartblockToggledEvents[0].extra.opening_reason,
    "embedPlaceholderButton",
    "Smartblock toggle telemetry has correct opening reason"
  );
  const shown = waitForTrustPanelEvent("popupshown");
  await window.gTrustPanelHandler.showPopup();
  await shown;

  EventUtils.synthesizeMouseAtCenter(
    document.getElementById("trustpanel-blocker-see-all"),
    {}
  );

  // Check if smartblock section is still there after unblock
  await TestUtils.waitForCondition(() => {
    return BrowserTestUtils.isVisible(
      tab.ownerDocument.getElementById("trustpanel-smartblock-toggle-container")
    );
  });

  // Check toggle is still there and is on now
  blockedEmbedToggle = getEmbedToggle();
  ok(blockedEmbedToggle, "Toggle exists in container");
  ok(BrowserTestUtils.isVisible(blockedEmbedToggle), "Toggle is visible");
  ok(blockedEmbedToggle.pressed, "Unblock toggle should be on");

  // Setup promise on custom event to wait for placeholders to finish replacing
  let smartblockScriptFinished = BrowserTestUtils.waitForContentEvent(
    tab.linkedBrowser,
    "smartblockEmbedScriptFinished",
    false,
    null,
    true
  );

  // click toggle to reblock (this will trigger a reload)
  // Note: clickjacking delay should not happen because panel not opened via embed button
  EventUtils.synthesizeMouseAtCenter(blockedEmbedToggle.buttonEl, {});

  // Wait for smartblock embed script to finish
  await smartblockScriptFinished;

  ok(!blockedEmbedToggle.pressed, "Unblock toggle should be off");

  // Check toggle telemetry is triggered
  smartblockToggledEvents = Glean.trustpanel.smartblockToggled.testGetValue();
  is(
    smartblockToggledEvents.length,
    2,
    "Smartblock toggle telemetry has correct number of events"
  );
  is(
    smartblockToggledEvents[1].extra.is_block,
    "true",
    "Smartblock toggle telemetry has correct is_block value"
  );
  is(
    smartblockToggledEvents[1].extra.shim_id,
    "EmbedTestShim",
    "Smartblock toggle telemetry has correct shim id"
  );
  // Note: the opening_reason is "unknown" since the test opened the
  // trust panel directly with a function call
  is(
    smartblockToggledEvents[1].extra.opening_reason,
    "unknown",
    "Smartblock toggle telemetry has correct opening reason"
  );

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    // Check that the "embed" was replaced with a placeholder
    let placeholder = content.document.querySelector(
      ".shimmed-embedded-content"
    );

    ok(placeholder, "Embed replaced with a placeholder after reblock");
  });

  await BrowserTestUtils.removeTab(tab);
});

add_task(async function test_smartblock_reopen_during_delay() {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    waitForLoad: true,
  });
  await loadSmartblockPageOnTab(tab);
  await clickOnPagePlaceholder(tab);

  const hidden = waitForTrustPanelEvent("popuphidden");
  EventUtils.synthesizeKey("KEY_Escape");
  await hidden;
  await clickOnPagePlaceholder(tab);

  const toggle = document.querySelector(
    "#trustpanel-smartblock-toggle-container moz-toggle"
  );
  ok(BrowserTestUtils.isVisible(toggle), "Reopening shows the embed controls");
  ok(toggle.disabled, "Reopening protects the toggle again");
  await TestUtils.waitForCondition(
    () => !toggle.disabled,
    "The reopened toggle becomes usable"
  );
  await BrowserTestUtils.removeTab(tab);
});
