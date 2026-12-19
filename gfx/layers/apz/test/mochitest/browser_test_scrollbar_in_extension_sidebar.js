"use strict";

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/browser/components/extensions/test/browser/head.js",
  this
);

add_task(async () => {
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_action: {
        default_popup: "popup.html",
        browser_style: true,
      },
    },

    files: {
      "popup.html": `
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              * {
                padding: 0;
                margin: 0;
              }
              body {
                height: 400px;
                width: 200px;
                overflow-y: auto;
                overflow-x: hidden;
              }
              li {
                display: flex;
                justify-content: center;
                align-items: center;
                height: 30vh;
                font-size: 200%;
              }
              li:nth-child(even){
                background-color: #ccc;
              }
            </style>
          </head>
          <body>
            <ul>
              <li>1</li>
              <li>2</li>
              <li>3</li>
              <li>4</li>
              <li>5</li>
              <li>6</li>
              <li>7</li>
              <li>8</li>
              <li>9</li>
              <li>10</li>
            </ul>
          </body>
        </html>`,
    },
  });

  await extension.startup();

  async function takeSnapshot(browser) {
    // Ensure there's no pending paint requests.
    // The below code is a simplified version of promiseAllPaintsDone in
    // paint_listener.js.
    await SpecialPowers.spawn(browser, [], async () => {
      return new Promise(resolve => {
        function waitForPaints() {
          // Wait until paint suppression has ended
          if (SpecialPowers.DOMWindowUtils.paintingSuppressed) {
            dump`waiting for paint suppression to end...`;
            content.window.setTimeout(waitForPaints, 0);
            return;
          }

          if (SpecialPowers.DOMWindowUtils.isMozAfterPaintPending) {
            dump`waiting for paint...`;
            content.window.addEventListener("MozAfterPaint", waitForPaints, {
              once: true,
            });
            return;
          }
          resolve();
        }
        waitForPaints();
      });
    });

    const snapshot = await SpecialPowers.spawn(browser, [], async () => {
      return SpecialPowers.snapshotWindowWithOptions(
        content.window,
        undefined /* use the default rect */,
        undefined /* use the default bgcolor */,
        { DRAWWINDOW_DRAW_VIEW: true } /* to capture scrollbars */
      )
        .toDataURL()
        .toString();
    });

    return snapshot;
  }

  const browserWindow = await BrowserTestUtils.openNewBrowserWindow();
  try {
    const browser = await openBrowserActionPanel(
      extension,
      browserWindow,
      true
    );
    const reference = await takeSnapshot(browser);
    const position = await SpecialPowers.spawn(browser, [], () => {
      const scroller = [
        content.document.scrollingElement,
        content.document.body,
      ].find(element => element.scrollHeight > element.clientHeight);
      Assert.ok(scroller, "The extension content overflows its viewport");
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "instant" });
      return scroller.scrollTop;
    });
    Assert.greater(position, 0, "The sidebar content scrolls");
    const scrolled = await takeSnapshot(browser);
    Assert.notEqual(
      scrolled,
      reference,
      "Scrolling repaints the visible rows and scrollbar"
    );
    await SpecialPowers.spawn(browser, [], () => {
      content.document.scrollingElement.scrollTo({
        top: 0,
        behavior: "instant",
      });
      content.document.body.scrollTo({ top: 0, behavior: "instant" });
    });
    const restored = await takeSnapshot(browser);
    Assert.equal(
      restored,
      reference,
      "Restoring the scroll position repaints the original content"
    );
    await closeBrowserAction(extension, browserWindow);
    Assert.ok(!browser.isConnected, "Closing destroys the document");
  } finally {
    await extension.unload();
    await BrowserTestUtils.closeWindow(browserWindow);
  }
});
