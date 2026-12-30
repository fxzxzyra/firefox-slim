/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_toTopLevelWidgetRect() {
  await BrowserTestUtils.withNewTab(
    "data:text/html;charset=utf-8,test",
    async browser => {
      // Start listening before requesting the coordinates from the same actor.
      const mouseDown = SpecialPowers.spawn(browser, [], async () => {
        const { clientX, clientY, button } =
          await ContentTaskUtils.waitForEvent(content, "mousedown");
        return { clientX, clientY, button };
      });
      const { x, y } = await SpecialPowers.spawn(browser, [], () =>
        content.windowUtils.toTopLevelWidgetRect(12, 34, 0, 0)
      );

      EventUtils.synthesizeMouseAtPoint(
        x / window.devicePixelRatio,
        y / window.devicePixelRatio,
        { button: 1 }
      );
      const event = await mouseDown;
      Assert.equal(event.button, 1);
      Assert.equal(event.clientX, 12);
      Assert.equal(event.clientY, 34);
    }
  );
});
