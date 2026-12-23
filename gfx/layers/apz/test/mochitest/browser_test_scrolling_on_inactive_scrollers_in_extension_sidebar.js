"use strict";

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/browser/components/extensions/test/browser/head.js",
  this
);
Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/gfx/layers/apz/test/mochitest/apz_test_utils.js",
  this
);

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/gfx/layers/apz/test/mochitest/apz_test_native_event_utils.js",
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
                height: 100vh;
                width: 100vw;
              }
              .flex {
                width: 100vw;
                display: flex;
                flex-direction: row;
                height: 100vh;
              }
              .overflow {
                flex: 1;
                overflow: auto;
                height: 100vh;
              }
              .overflow div {
                height: 400vh;
              }
            </style>
          </head>
          <body>
            <div class="flex">
              <div class="overflow"><div>123</div></div>
              <div class="overflow"><div>123</div></div>
            </div>
          </body>
        </html>`,
    },
  });

  await extension.startup();

  try {
    await SpecialPowers.pushPrefEnv({
      set: [
        ["apz.wr.activate_all_scroll_frames", false],
        ["apz.wr.activate_all_scroll_frames_when_fission", false],
      ],
    });

    // Open the extension action in the sidebar.
    const browserForPopup = await openBrowserActionPanel(
      extension,
      undefined,
      true
    );

    // Flush APZ repaints and waits for MozAfterPaint to make sure APZ state is
    // stable.
    await promiseApzFlushedRepaintsInContent(browserForPopup);

    // A Promise to wait for one scroll event for each scrollable element.
    const scrollEventsPromise = SpecialPowers.spawn(browserForPopup, [], () => {
      let promises = [];
      content.document.querySelectorAll(".overflow").forEach(element => {
        let promise = new Promise(resolve => {
          element.addEventListener(
            "scroll",
            () => {
              resolve();
            },
            { once: true }
          );
        });
        promises.push(promise);
      });
      return Promise.all(promises);
    });

    const targets = await SpecialPowers.spawn(browserForPopup, [], () => {
      return Array.from(
        content.document.querySelectorAll(".overflow"),
        element => {
          const bounds = element.getBoundingClientRect();
          Assert.greater(element.scrollHeight, element.clientHeight);
          return {
            x: bounds.x + bounds.width / 2,
            y: bounds.y + bounds.height / 2,
          };
        }
      );
    });
    for (const { x, y } of targets) {
      await promiseNativeWheelAndWaitForObserver(
        browserForPopup,
        x,
        y,
        0,
        -100
      );
    }

    // Flush APZ repaints and waits for MozAfterPaint to make sure the scroll has
    // been reflected on the main thread.
    const apzPromise = promiseApzFlushedRepaintsInContent(browserForPopup);

    await Promise.all([apzPromise, scrollEventsPromise]);

    const scrollTops = await SpecialPowers.spawn(browserForPopup, [], () => {
      let result = [];
      content.document.querySelectorAll(".overflow").forEach(element => {
        result.push(element.scrollTop);
      });
      return result;
    });

    ok(
      scrollTops[0] > 0,
      "Mouse wheel scrolling works in each sidebar scroller"
    );
    ok(
      scrollTops[1] > 0,
      "Mouse wheel scrolling works in each sidebar scroller"
    );
    await closeBrowserAction(extension);
    ok(!browserForPopup.isConnected, "Closing destroys the action document");
  } finally {
    await extension.unload();
  }
});
