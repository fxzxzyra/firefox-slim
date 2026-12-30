/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

// Opening many windows take long time on some configuration.
requestLongerTimeout(6);

const TEST_URL =
  "https://example.com/browser/browser/components/tabbrowser/test/browser/tabs/file_window_open.html";

const normalEvent = {};
const shiftEvent = { shiftKey: true };
const ctrlEvent = { ctrlKey: true };
const ctrlShiftEvent = { ctrlKey: true, shiftKey: true };

const altEvent = { altKey: true };
const altShiftEvent = { altKey: true, shiftKey: true };
const altCtrlEvent = { altKey: true, ctrlKey: true };
const altCtrlShiftEvent = { altKey: true, ctrlKey: true, shiftKey: true };

const middleEvent = { button: 1 };
const middleShiftEvent = { button: 1, shiftKey: true };
const middleCtrlEvent = { button: 1, ctrlKey: true };
const middleCtrlShiftEvent = { button: 1, ctrlKey: true, shiftKey: true };

add_task(async function testMouse() {
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      // type, id, options, result
      ["mouse", "#instant", normalEvent, "tab"],
      ["mouse", "#instant", shiftEvent, "window"],
      ["mouse", "#instant", ctrlEvent, "tab-bg"],
      ["mouse", "#instant", ctrlShiftEvent, "tab"],

      ["mouse", "#instant-popup", normalEvent, "popup"],
      ["mouse", "#instant-popup", shiftEvent, "popup"],
      ["mouse", "#instant-popup", ctrlEvent, "tab-bg"],
      ["mouse", "#instant-popup", ctrlShiftEvent, "tab"],

      ["mouse", "#delayed", normalEvent, "tab"],
      ["mouse", "#delayed", shiftEvent, "window"],
      ["mouse", "#delayed", ctrlEvent, "tab-bg"],
      ["mouse", "#delayed", ctrlShiftEvent, "tab"],

      ["mouse", "#delayed-popup", normalEvent, "popup"],
      ["mouse", "#delayed-popup", shiftEvent, "popup"],
      ["mouse", "#delayed-popup", ctrlEvent, "tab-bg"],
      ["mouse", "#delayed-popup", ctrlShiftEvent, "tab"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

add_task(async function testAlt() {
  // Alt key shouldn't affect the behavior.
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      ["mouse", "#instant", altEvent, "tab"],
      ["mouse", "#instant", altShiftEvent, "window"],
      ["mouse", "#instant", altCtrlEvent, "tab-bg"],
      ["mouse", "#instant", altCtrlShiftEvent, "tab"],

      ["mouse", "#instant-popup", altEvent, "popup"],
      ["mouse", "#instant-popup", altShiftEvent, "popup"],
      ["mouse", "#instant-popup", altCtrlEvent, "tab-bg"],
      ["mouse", "#instant-popup", altCtrlShiftEvent, "tab"],

      ["mouse", "#delayed", altEvent, "tab"],
      ["mouse", "#delayed", altShiftEvent, "window"],
      ["mouse", "#delayed", altCtrlEvent, "tab-bg"],
      ["mouse", "#delayed", altCtrlShiftEvent, "tab"],

      ["mouse", "#delayed-popup", altEvent, "popup"],
      ["mouse", "#delayed-popup", altShiftEvent, "popup"],
      ["mouse", "#delayed-popup", altCtrlEvent, "tab-bg"],
      ["mouse", "#delayed-popup", altCtrlShiftEvent, "tab"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

add_task(async function testMiddleMouse() {
  // Middle click is equivalent to ctrl key.
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      ["mouse", "#instant", middleEvent, "tab-bg"],
      ["mouse", "#instant", middleShiftEvent, "tab"],
      ["mouse", "#instant", middleCtrlEvent, "tab-bg"],
      ["mouse", "#instant", middleCtrlShiftEvent, "tab"],

      ["mouse", "#instant-popup", middleEvent, "tab-bg"],
      ["mouse", "#instant-popup", middleShiftEvent, "tab"],
      ["mouse", "#instant-popup", middleCtrlEvent, "tab-bg"],
      ["mouse", "#instant-popup", middleCtrlShiftEvent, "tab"],

      ["mouse", "#delayed", middleEvent, "tab-bg"],
      ["mouse", "#delayed", middleShiftEvent, "tab"],
      ["mouse", "#delayed", middleCtrlEvent, "tab-bg"],
      ["mouse", "#delayed", middleCtrlShiftEvent, "tab"],

      ["mouse", "#delayed-popup", middleEvent, "tab-bg"],
      ["mouse", "#delayed-popup", middleShiftEvent, "tab"],
      ["mouse", "#delayed-popup", middleCtrlEvent, "tab-bg"],
      ["mouse", "#delayed-popup", middleCtrlShiftEvent, "tab"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

add_task(async function testBackgroundPrefTests() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.tabs.loadInBackground", false]],
  });

  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      ["mouse", "#instant", ctrlEvent, "tab"],
      ["mouse", "#instant", ctrlShiftEvent, "tab-bg"],
    ];
    await runWindowOpenTests(browser, tests);
  });

  await SpecialPowers.popPrefEnv();
});

add_task(async function testSpaceKey() {
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      // Ctrl+Space does not activate the button.

      ["VK_SPACE", "#instant", normalEvent, "tab"],
      ["VK_SPACE", "#instant", shiftEvent, "window"],

      ["VK_SPACE", "#instant-popup", normalEvent, "popup"],
      ["VK_SPACE", "#instant-popup", shiftEvent, "popup"],

      ["VK_SPACE", "#delayed", normalEvent, "tab"],
      ["VK_SPACE", "#delayed", shiftEvent, "window"],

      ["VK_SPACE", "#delayed-popup", normalEvent, "popup"],
      ["VK_SPACE", "#delayed-popup", shiftEvent, "popup"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

add_task(async function testEnterKey() {
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      ["KEY_Enter", "#link-instant", normalEvent, "tab"],
      ["KEY_Enter", "#link-instant", shiftEvent, "window"],

      ["KEY_Enter", "#link-instant-popup", normalEvent, "popup"],
      ["KEY_Enter", "#link-instant-popup", shiftEvent, "popup"],

      ["KEY_Enter", "#link-delayed", normalEvent, "tab"],
      ["KEY_Enter", "#link-delayed", shiftEvent, "window"],

      ["KEY_Enter", "#link-delayed-popup", normalEvent, "popup"],
      ["KEY_Enter", "#link-delayed-popup", shiftEvent, "popup"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

add_task(async function testUserDefinedShortcut() {
  await BrowserTestUtils.withNewTab(TEST_URL, async function (browser) {
    const tests = [
      // Trigger user-defined shortcut key, where modifiers shouldn't affect.

      ["x", "#instant", normalEvent, "tab"],
      ["x", "#instant", shiftEvent, "tab"],
      ["x", "#instant", ctrlEvent, "tab"],
      ["x", "#instant", ctrlShiftEvent, "tab"],

      ["y", "#instant", normalEvent, "popup"],
      ["y", "#instant", shiftEvent, "popup"],
      ["y", "#instant", ctrlEvent, "popup"],
      ["y", "#instant", ctrlShiftEvent, "popup"],
    ];
    await runWindowOpenTests(browser, tests);
  });
});

async function runWindowOpenTests(browser, tests) {
  for (const [type, id, event, result] of tests) {
    let eventStr = JSON.stringify(event);

    let openPromise;
    if (result == "tab" || result == "tab-bg") {
      openPromise = BrowserTestUtils.waitForNewTab(
        gBrowser,
        "about:blank",
        true
      );
    } else {
      openPromise = BrowserTestUtils.waitForNewWindow({
        url: "about:blank",
      });
    }

    if (type == "mouse") {
      BrowserTestUtils.synthesizeMouseAtCenter(id, { ...event }, browser);
    } else {
      // Make sure the keyboard activates a simple button on the page.
      await SpecialPowers.spawn(browser, [], () => {
        content.document.querySelector("#focus-result").value = "";
        content.document.querySelector("#focus-check").focus();
      });
      BrowserTestUtils.synthesizeKey("VK_SPACE", {}, browser);
      await SpecialPowers.spawn(browser, [], async () => {
        await ContentTaskUtils.waitForCondition(
          () => content.document.querySelector("#focus-result").value === "ok"
        );
      });

      // Once confirmed the keyboard event works, send the actual event
      // that calls window.open.
      await SpecialPowers.spawn(browser, [id], elementId => {
        content.document.querySelector(elementId).focus();
      });
      BrowserTestUtils.synthesizeKey(type, { ...event }, browser);
    }

    const openedThing = await openPromise;

    if (result == "tab" || result == "tab-bg") {
      const newTab = openedThing;

      if (result == "tab") {
        Assert.equal(
          gBrowser.selectedTab,
          newTab,
          `${id} with ${type} and ${eventStr} opened a foreground tab`
        );
      } else {
        Assert.notEqual(
          gBrowser.selectedTab,
          newTab,
          `${id} with ${type} and ${eventStr} opened a background tab`
        );
      }

      gBrowser.removeTab(newTab);
    } else {
      const newWindow = openedThing;

      const tabs = newWindow.document.getElementById("TabsToolbar");
      if (result == "window") {
        ok(
          !tabs.collapsed,
          `${id} with ${type} and ${eventStr} opened a regular window`
        );
      } else {
        ok(
          tabs.collapsed,
          `${id} with ${type} and ${eventStr} opened a popup window`
        );
      }

      const closedPopupPromise = BrowserTestUtils.windowClosed(newWindow);
      newWindow.close();
      await closedPopupPromise;

      // Make sure the focus comes back to this window before proceeding
      // to the next test.
      if (Services.focus.focusedWindow != window) {
        const focusBack = BrowserTestUtils.waitForEvent(window, "focus", true);
        window.focus();
        await focusBack;
      }
    }
  }
}
