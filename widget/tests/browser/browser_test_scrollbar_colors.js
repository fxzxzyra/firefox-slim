"use strict";

add_task(async () => {
  const URL_ROOT = getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content/",
    "http://mochi.test:8888/"
  );

  const tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    URL_ROOT + "helper_scrollbar_colors.html"
  );

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    Services.scriptloader.loadSubScript(
      "chrome://mochikit/content/tests/SimpleTest/WindowSnapshot.js",
      this
    );

    const references = [
      // Yellow background
      ["255,255,0", 7744],
      // Blue scrollbar face
      ["0,0,255", 368],
      // Cyan scrollbar track
      ["0,255,255", 1852],
    ];

    function countPixels(canvas) {
      let result = new Map();
      let ctx = canvas.getContext("2d");
      let image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let data = image.data;
      let size = image.width * image.height;
      for (let i = 0; i < size; i++) {
        let key = data.subarray(i * 4, i * 4 + 3).toString();
        let value = result.get(key);
        value = value ? value : 0;
        result.set(key, value + 1);
      }
      return result;
    }

    let outer = content.document.querySelector(".outer");
    let outerRect = outer.getBoundingClientRect();
    const overlay =
      outerRect.width == outer.clientWidth &&
      outerRect.height == outer.clientHeight;
    content.document.querySelector("#style").textContent = `
        .outer { scrollbar-color: blue cyan; }
      `;
    if (overlay) {
      // Overlay scrollbars may be invisible until the user scrolls.
      is(
        content.getComputedStyle(outer).scrollbarColor,
        "rgb(0, 0, 255) rgb(0, 255, 255)",
        "The overlay scrollbar uses the requested thumb and track colors"
      );
      return;
    }

    let canvas = snapshotRect(content.window, outerRect);
    let stats = countPixels(canvas);
    for (let [color, count] of references) {
      let value = stats.get(color);
      is(value, count, `Pixel count of color ${color}`);
    }
  });

  BrowserTestUtils.removeTab(tab);
});
