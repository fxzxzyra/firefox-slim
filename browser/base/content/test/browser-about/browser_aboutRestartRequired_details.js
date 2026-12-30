/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// about:restartrequired loads in the parent process, so its DOM nodes can be
// reached directly.
async function expandedState(toggle) {
  await toggle.updateComplete;
  return toggle.shadowRoot
    .querySelector("button")
    .getAttribute("aria-expanded");
}

add_task(async function test_more_details_toggle() {
  await BrowserTestUtils.withNewTab("about:restartrequired", async browser => {
    let doc = browser.contentDocument;
    let toggle = doc.getElementById("details-toggle");
    let details = doc.getElementById("more-details");

    // The a11y checks that run over synthetic clicks read layout without
    // flushing, so give the toggle a chance to be laid out first.
    await TestUtils.waitForCondition(
      () => toggle.getBoundingClientRect().height > 0,
      "Waiting for the toggle button to be laid out."
    );

    Assert.ok(details.hidden, "Details start collapsed");
    Assert.equal(await expandedState(toggle), "false");
    for (const expanded of [true, false]) {
      toggle.click();
      Assert.equal(!details.hidden, expanded, "Details visibility");
      Assert.equal(
        await expandedState(toggle),
        String(expanded),
        "The button reports the visibility of the details"
      );
    }
  });
});
