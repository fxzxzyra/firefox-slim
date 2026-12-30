/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["test.wait300msAfterTabSwitch", true]],
  });
});

add_task(async function testCornerSnapping() {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: TEST_PAGE },
    async browser => {
      const pipWin = await triggerPictureInPicture(browser, "no-controls");
      const controls = pipWin.document.getElementById("controls");
      const { availLeft: left, availTop: top, availWidth, availHeight } =
        pipWin.screen;
      const right = left + availWidth - pipWin.innerWidth;
      const bottom = top + availHeight - pipWin.innerHeight;

      async function waitForPosition(x, y) {
        await TestUtils.waitForCondition(
          () =>
            Math.abs(pipWin.screenX - x) <= ACCEPTABLE_DIFFERENCE &&
            Math.abs(pipWin.screenY - y) <= ACCEPTABLE_DIFFERENCE,
          `Waiting for the player at (${x}, ${y})`
        );
      }

      // Start inside a quadrant and drag without crossing its midpoint.
      // Ctrl snaps to the edge in the direction of travel.
      const x = left + 50;
      const y = top + 50;
      try {
        for (const [startX, startY, dx, dy, endX, endY] of [
          [x, y, -30, 0, left, top],
          [x, y, 0, -30, left, top],
          [x, y, 30, 0, right, top],
          [x, y, 0, 30, left, bottom],
          [right - 50, y, 0, 30, right, bottom],
          [right - 50, bottom - 50, -30, 0, left, bottom],
          [x, bottom - 50, 0, -30, left, top],
        ]) {
          pipWin.moveTo(startX, startY);
          await waitForPosition(startX, startY);
          EventUtils.sendMouseEvent({ type: "mouseup" }, controls, pipWin);

          pipWin.moveTo(startX + dx, startY + dy);
          await waitForPosition(startX + dx, startY + dy);
          EventUtils.sendMouseEvent(
            { type: "mouseup", ctrlKey: true },
            controls,
            pipWin
          );
          await waitForPosition(endX, endY);
        }
      } finally {
        await ensureMessageAndClosePiP(browser, "no-controls", pipWin, false);
      }
    }
  );
});
