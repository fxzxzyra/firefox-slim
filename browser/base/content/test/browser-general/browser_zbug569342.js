/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

async function checkFindEnabled(url) {
  await BrowserTestUtils.withNewTab(url, async browser => {
    ok(
      !document.getElementById("cmd_find").hasAttribute("disabled"),
      `Find enabled on ${url}`
    );
    browser.focus();
    EventUtils.synthesizeKey("f", { accelKey: true });
    await TestUtils.waitForCondition(() => {
      let bar = gBrowser.getCachedFindBar();
      return bar && !bar.hidden && bar.matches(":focus-within");
    }, `Find bar opens on ${url}`);
    let bar = gBrowser.getCachedFindBar();
    let closed = BrowserTestUtils.waitForEvent(bar, "findbarclose");
    EventUtils.synthesizeKey("KEY_Escape");
    await closed;
    ok(bar.hidden, `Find bar closes on ${url}`);
  });
}

add_task(async function findBarDisabledOnSomePages() {
  await checkFindEnabled("about:addons");

  for (let url of [
    "about:preferences",
    "about:settings",
    "about:firefoxview",
    "about:downloads",
  ]) {
    await BrowserTestUtils.withNewTab(url, async browser => {
      ok(
        document.getElementById("cmd_find").hasAttribute("disabled"),
        `Find disabled on ${url}`
      );
      browser.focus();
      await BrowserTestUtils.synthesizeKey("/", {}, browser);
      EventUtils.synthesizeKey("f", { accelKey: true });
      await TestUtils.waitForTick();
      let bar = gBrowser.getCachedFindBar();
      ok(!bar || bar.hidden, `Page search keeps the find bar hidden on ${url}`);
    });
  }

  await checkFindEnabled("about:about");
});
