/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Keep strong references to the nested document out of the collection check.
async function removeFocusedInput() {
  const frame = document.createXULElement("iframe");
  frame.setAttribute("type", "content");
  const loaded = BrowserTestUtils.waitForEvent(frame, "load");
  frame.setAttribute("src", getRootDirectory(gTestPath) + "focus_frame.xhtml");
  gBrowser.getBrowserContainer().appendChild(frame);
  try {
    await loaded;
    const inner = frame.contentDocument.querySelector("iframe");
    await SimpleTest.promiseFocus(inner);
    const input = inner.contentDocument.querySelector("input");
    input.focus();
    Assert.equal(inner.contentDocument.activeElement, input);
    const ref = Cu.getWeakReference(inner.contentWindow);
    input.remove();
    return ref;
  } finally {
    frame.remove();
  }
}

add_task(async function test_removed_input_releases_frame() {
  const ref = await removeFocusedInput();
  // Let teardown run before collecting the detached frame.
  for (let i = 0; i < 3 && ref.get(); i++) {
    await TestUtils.waitForTick();
    await new Promise(resolve => SpecialPowers.exactGC(resolve));
  }
  Assert.ok(!ref.get(), "Removing the focused input releases its window");
});
