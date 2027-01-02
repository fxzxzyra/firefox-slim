/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_history_focus_after_resize() {
  await PlacesUtils.history.clear();
  const now = new Date();
  const pages = Array.from({ length: 200 }, (_, i) => ({
    url: `https://example.net/resize/${i}`,
    visits: [{ date: now }],
  }));
  registerCleanupFunction(() => PlacesUtils.history.clear());
  await PlacesUtils.history.insertMany(pages);

  await withFirefoxView({ openNewWindow: true }, async browser => {
    const win = browser.ownerGlobal;
    const { document } = browser.contentWindow;
    await navigateToViewAndWait(document, "history");
    const history = document.querySelector("view-history");
    await TestUtils.waitForCondition(
      () => history.getNodesInOrder().length == pages.length,
      "The history collection has loaded"
    );
    const nodes = history.getNodesInOrder();
    const last = nodes.at(-1);
    nodes[0].list.scrollIntoView({ block: "start" });
    await TestUtils.waitForCondition(() => nodes[0].domNode);
    nodes[0].domNode.focus();
    EventUtils.synthesizeKey("KEY_End", {}, browser.contentWindow);
    await TestUtils.waitForCondition(() => last.domNode?.matches(":focus"));

    win.restore();
    const height = win.outerHeight;
    win.resizeTo(win.outerWidth, height > 700 ? 540 : 900);
    await TestUtils.waitForCondition(
      () => win.outerHeight != height,
      "The window height changed"
    );
    await new Promise(resolve =>
      browser.contentWindow.requestAnimationFrame(resolve)
    );
    Assert.ok(
      last.domNode?.matches(":focus"),
      "Resizing keeps focus on the same history entry"
    );
    EventUtils.synthesizeKey("KEY_ArrowUp", {}, browser.contentWindow);
    await TestUtils.waitForCondition(
      () => nodes.at(-2).domNode?.matches(":focus"),
      "The preceding history entry remains reachable after resizing"
    );
  });
});
