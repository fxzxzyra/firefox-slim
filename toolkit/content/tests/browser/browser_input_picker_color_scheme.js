/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const panelId = "DateTimePickerPanel";

async function openPicker(browser) {
  let shown = BrowserTestUtils.waitForEvent(
    document.getElementById("mainPopupSet"),
    "popupshown",
    false,
    event => event.target.id == panelId
  );

  await SpecialPowers.spawn(browser, [], async () => {
    await SpecialPowers.contentTransformsReceived(content);
    content.document.notifyUserGestureActivation();
    content.document.querySelector("input").showPicker();
  });

  let panel = (await shown).target;
  let frame = panel.querySelector(`#${panelId}PopupFrame`);
  await TestUtils.waitForCondition(
    () =>
      frame.contentDocument?.readyState == "complete" &&
      frame.contentDocument.documentURI != "about:blank",
    `${panelId} frame loaded`
  );
  return { panel, frame };
}

async function assertColorScheme(inputStyle, expected) {
  let html = `<input type="date" style="${inputStyle}">`;
  await BrowserTestUtils.withNewTab(
    `data:text/html,${encodeURIComponent(html)}`,
    async browser => {
      let { panel, frame } = await openPicker(browser);

      Assert.equal(
        window.getComputedStyle(panel).colorScheme,
        expected,
        `${panelId} for ${html}`
      );
      Assert.equal(
        frame.contentWindow.matchMedia("(prefers-color-scheme: dark)").matches,
        expected == "dark",
        "The scheme reaches the document inside the picker frame"
      );

      let hidden = BrowserTestUtils.waitForEvent(panel, "popuphidden");
      panel.hidePopup();
      await hidden;
    }
  );
}

registerCleanupFunction(() => {
  // The panel keeps its iframe for the lifetime of the window.
  document.getElementById(`${panelId}PopupFrame`)?.remove();
});

add_task(async function test_date_picker() {
  await assertColorScheme("", "light");
  await assertColorScheme("color-scheme: dark", "dark");
  await assertColorScheme("color-scheme: light", "light");
});
