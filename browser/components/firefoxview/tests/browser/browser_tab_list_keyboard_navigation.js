/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_open_tab_row_navigation() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    let win = browser.documentGlobal;

    await navigateToViewAndWait(document, "opentabs");
    const openTabs = document.querySelector("view-opentabs[name=opentabs]");

    await TestUtils.waitForCondition(
      () => openTabs.viewCards[0].tabList?.rowEls.length === 1,
      "The tab list hasn't rendered"
    );

    // Focus tab row
    let tabRow = openTabs.viewCards[0].tabList.rowEls[0];
    let tabRowFocused = BrowserTestUtils.waitForEvent(tabRow, "focus", win);
    tabRow.focus();
    await tabRowFocused;
    info("The tab row main element has focus.");

    // Navigate right to context menu button
    let secondaryButtonFocused = BrowserTestUtils.waitForEvent(
      tabRow.secondaryButtonEl,
      "focus",
      win
    );
    EventUtils.synthesizeKey("KEY_ArrowRight", {}, win);
    await secondaryButtonFocused;
    info("The context menu button has focus.");

    // Navigate right to close button
    let tertiaryButtonFocused = BrowserTestUtils.waitForEvent(
      tabRow.tertiaryButtonEl,
      "focus",
      win
    );
    EventUtils.synthesizeKey("KEY_ArrowRight", {}, win);
    await tertiaryButtonFocused;
    info("The close button has focus");

    // Navigate left to context menu button
    secondaryButtonFocused = BrowserTestUtils.waitForEvent(
      tabRow.secondaryButtonEl,
      "focus",
      win
    );
    EventUtils.synthesizeKey("KEY_ArrowLeft", {}, win);
    await secondaryButtonFocused;
    info("The context menu button has focus.");

    // Navigate left to tab row main element
    tabRowFocused = BrowserTestUtils.waitForEvent(tabRow.mainEl, "focus", win);
    EventUtils.synthesizeKey("KEY_ArrowLeft", {}, win);
    await tabRowFocused;
    info("The tab row main element has focus.");
  });

  cleanupTabs();
});

add_task(async function test_focus_moves_after_unmute() {
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    let win = browser.documentGlobal;
    await navigateToViewAndWait(document, "opentabs");
    let openTabs = document.querySelector("view-opentabs[name=opentabs]");
    await openTabs.updateComplete;
    await TestUtils.waitForCondition(
      () => openTabs.viewCards[0].tabList.rowEls.length,
      "The tab list has rendered."
    );
    await openTabs.openTabsTarget.readyWindowsPromise;
    let card = openTabs.viewCards[0];
    const row = () => card.tabList.rowEls[0];
    for (const navigate of [false, true]) {
      row().muteOrUnmuteTab();
      await TestUtils.waitForCondition(
        () => row()?.indicators.includes("muted") && row().mediaButtonEl,
        "The muted tab has a media button."
      );

      if (navigate) {
        row().mainEl.focus();
        ok(isActiveElement(row().mainEl), "The main link has focus.");
        EventUtils.synthesizeKey("KEY_ArrowRight", {}, win);
        ok(
          isActiveElement(row().mediaButtonEl),
          "Focus moves to the media button."
        );
        EventUtils.synthesizeKey("KEY_ArrowRight", {}, win);
        ok(
          isActiveElement(row().secondaryButtonEl),
          "Focus moves to the menu."
        );
        ok(
          row().indicators.includes("muted"),
          "Navigation does not unmute the tab."
        );
        EventUtils.synthesizeKey("KEY_ArrowLeft", {}, win);
      } else {
        row().mediaButtonEl.focus();
      }
      ok(isActiveElement(row().mediaButtonEl), "The media button has focus.");
      EventUtils.synthesizeKey("KEY_Enter", {}, win);
      await TestUtils.waitForCondition(
        () =>
          row() && !row().indicators.includes("muted") && !row().mediaButtonEl,
        "Unmuting a silent tab removes its media button."
      );
      ok(
        isActiveElement(row().secondaryButtonEl),
        "Focus moves to the menu after unmuting."
      );
    }
  });

  cleanupTabs();
});

add_task(async function test_open_tab_row_with_sound_navigation() {
  const tabWithSound = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "http://mochi.test:8888/browser/dom/base/test/file_audioLoop.html",
    true
  );
  await TestUtils.waitForCondition(
    () => tabWithSound.hasAttribute("soundplaying"),
    "Tab is playing sound"
  );
  await withFirefoxView({}, async browser => {
    const { document } = browser.contentWindow;
    const win = browser.documentGlobal;
    await navigateToViewAndWait(document, "opentabs");
    const openTabs = document.querySelector("view-opentabs[name=opentabs]");
    const row = () =>
      Array.from(openTabs.viewCards[0]?.tabList?.rowEls ?? []).find(
        item => item.tabElement === tabWithSound
      );
    await TestUtils.waitForCondition(
      () => row()?.mediaButtonEl,
      "The playing tab has a media button."
    );

    row().mainEl.focus();
    for (const [key, control] of [
      ["KEY_ArrowRight", "mediaButtonEl"],
      ["KEY_ArrowRight", "secondaryButtonEl"],
      ["KEY_ArrowRight", "tertiaryButtonEl"],
      ["KEY_ArrowLeft", "secondaryButtonEl"],
      ["KEY_ArrowLeft", "mediaButtonEl"],
      ["KEY_ArrowLeft", "mainEl"],
      ["KEY_ArrowRight", "mediaButtonEl"],
    ]) {
      EventUtils.synthesizeKey(key, {}, win);
      ok(isActiveElement(row()[control]), `${key} moves focus to ${control}`);
    }

    for (const indicator of ["muted", "soundplaying"]) {
      EventUtils.synthesizeKey("KEY_Enter", {}, win);
      await TestUtils.waitForCondition(
        () => row()?.indicators.includes(indicator),
        `The tab is ${indicator}`
      );
      ok(
        isActiveElement(row().mediaButtonEl),
        "The media button keeps focus during playback."
      );
    }
  });

  cleanupTabs();
});
