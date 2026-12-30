/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Test for Bug 1297539
 * Test that the content event "pasteTransferable"
 * (mozilla::EventMessage::eContentCommandPasteTransferable)
 * is handled correctly for plain text and html in the remote case.
 *
 * Original test test_bug525389.html for command content event
 * "pasteTransferable" runs only in the content process.
 * This doesn't test the remote case.
 *
 */

"use strict";

async function pasteTransferable(browser, selector, flavor, data) {
  await BrowserTestUtils.synthesizeMouseAtCenter(selector, {}, browser);

  let transferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  transferable.init(window.docShell.QueryInterface(Ci.nsILoadContext));
  let value = Cc["@mozilla.org/supports-string;1"].createInstance(
    Ci.nsISupportsString
  );
  value.data = data;
  transferable.setTransferData(flavor, value);

  let input = BrowserTestUtils.waitForContentEvent(browser, "input");
  window.windowUtils.sendContentCommandEvent("pasteTransferable", transferable);
  await input;
}

add_task(async function test_paste_transferable_plain_text() {
  await BrowserTestUtils.withNewTab(
    "data:text/html,<textarea></textarea>",
    async browser => {
      let text = "<b>Plain text</b>";
      await pasteTransferable(browser, "textarea", "text/plain", text);
      await SpecialPowers.spawn(browser, [text], expected => {
        is(content.document.querySelector("textarea").value, expected);
      });
    }
  );
});

add_task(async function test_paste_transferable_html() {
  await BrowserTestUtils.withNewTab(
    "data:text/html,<div contenteditable></div>",
    async browser => {
      let html = "<b>Bold Text</b><i>italics</i>";
      await pasteTransferable(browser, "div", "text/html", html);
      await SpecialPowers.spawn(browser, [], () => {
        let editor = content.document.querySelector("div");
        is(editor.querySelector("b").textContent, "Bold Text");
        is(editor.querySelector("i").textContent, "italics");
      });
    }
  );
});
