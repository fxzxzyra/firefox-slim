"use strict";

/* exported testPopupSize, checkPopupViewport */
/* import-globals-from head.js */

async function checkPopupViewport(browser, standardsMode = true) {
  const initial = await promiseContentDimensions(browser);
  Assert.equal(initial.isStandards, standardsMode);
  Assert.greater(
    initial.window.innerWidth,
    0,
    "The popup has a visible viewport"
  );
  Assert.greater(
    initial.window.innerHeight,
    0,
    "The popup has a visible viewport"
  );

  for (const oversized of [true, false, true]) {
    await SpecialPowers.spawn(browser, [oversized], large => {
      const body = content.document.body;
      body.style.margin = "0";
      body.style.width = large ? `${content.innerWidth * 2}px` : "100px";
      body.style.height = large ? `${content.innerHeight * 2}px` : "100px";
    });
    const dimensions = await promiseContentDimensions(browser);
    Assert.equal(
      dimensions.window.innerWidth,
      initial.window.innerWidth,
      "Content does not change the sidebar viewport width"
    );
    Assert.equal(
      dimensions.window.innerHeight,
      initial.window.innerHeight,
      "Content does not change the sidebar viewport height"
    );
    Assert.equal(
      dimensions.window.scrollMaxX > 0,
      oversized,
      "Horizontal overflow follows the content size"
    );
    Assert.equal(
      dimensions.window.scrollMaxY > 0,
      oversized,
      "Vertical overflow follows the content size"
    );
    if (oversized) {
      const scrolled = await SpecialPowers.spawn(browser, [], () => {
        content.scrollTo({
          top: content.scrollMaxY,
          left: content.scrollMaxX,
          behavior: "instant",
        });
        return { x: content.scrollX, y: content.scrollY };
      });
      Assert.greater(scrolled.x, 0, "Overflow remains horizontally scrollable");
      Assert.greater(scrolled.y, 0, "Overflow remains vertically scrollable");
    }
  }
}

async function testPopupSize(standardsMode, browserWin = window) {
  const extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_action: {
        default_popup: "popup.html",
        default_area: "navbar",
        browser_style: false,
      },
    },
    files: {
      "popup.html": `${standardsMode ? "<!doctype html>" : ""}<html><head><meta charset="utf-8"></head><body></body></html>`,
    },
  });
  await extension.startup();
  try {
    for (const area of [
      CustomizableUI.AREA_NAVBAR,
      CustomizableUI.AREA_ADDONS,
    ]) {
      CustomizableUI.addWidgetToArea(
        getBrowserActionWidget(extension).id,
        area
      );
      const browser = await openBrowserActionPanel(extension, browserWin, true);
      await checkPopupViewport(browser, standardsMode);
      await closeBrowserAction(extension, browserWin);
      Assert.ok(!browser.isConnected, "Closing destroys the popup browser");
    }
  } finally {
    await extension.unload();
  }
}
