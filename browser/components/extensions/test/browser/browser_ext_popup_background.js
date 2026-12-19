"use strict";

async function checkPopupBackground(browser, backgroundCheck) {
  const view = window.SidebarController.extensionPopup.viewNode;
  const getBackground = () =>
    SpecialPowers.spawn(
      browser,
      [],
      () => content.windowUtils.canvasBackgroundColor
    );
  const waitForBackground = expected =>
    TestUtils.waitForCondition(
      () => getComputedStyle(view).backgroundColor === expected,
      "The sidebar popup applies its document background"
    );
  const initial = await getBackground();
  await waitForBackground(initial);
  backgroundCheck(initial);

  await SpecialPowers.spawn(browser, [], () => {
    content.document.body.style.backgroundColor = "black";
  });
  await waitForBackground("rgb(0, 0, 0)");
  await SpecialPowers.spawn(browser, [], () => {
    content.document.body.style.backgroundColor = "rgba(1, 2, 3, .9)";
  });
  await waitForBackground("rgb(255, 255, 255)");
}

add_task(async function testPopupBackground() {
  let testCases = [
    {
      browser_style: false,
      popup: `
        <!doctype html>
        <body style="width: 100px; height: 100px; background-color: green">
        </body>
      `,
      background_check: function (bg) {
        is(bg, "rgb(0, 128, 0)", "Initial background should be green");
      },
    },
    {
      browser_style: false,
      popup: `
        <!doctype html>
        <body style="width: 100px; height: 100px"">
        </body>
      `,
      background_check: function (bg) {
        is(bg, "rgb(255, 255, 255)", "Initial background should be white");
      },
    },
    {
      browser_style: false,
      popup: `
        <!doctype html>
        <meta name=color-scheme content=light>
        <body style="width: 100px; height: 100px;">
        </body>
      `,
      background_check: function (bg) {
        is(bg, "rgb(255, 255, 255)", "Initial background should be white");
      },
    },
    {
      browser_style: false,
      popup: `
        <!doctype html>
        <meta name=color-scheme content=dark>
        <body style="width: 100px; height: 100px;">
        </body>
      `,
      background_check: function (bg) {
        isnot(
          bg,
          "rgb(255, 255, 255)",
          "Initial background should not be white"
        );
      },
    },
  ];
  for (let { browser_style, popup, background_check } of testCases) {
    info(`Testing browser_style: ${browser_style} popup: ${popup}`);
    let extension = ExtensionTestUtils.loadExtension({
      background() {
        browser.tabs.query({ active: true, currentWindow: true }, tabs => {
          browser.pageAction.show(tabs[0].id);
        });
      },

      manifest: {
        browser_action: {
          default_popup: "popup.html",
          default_area: "navbar",
          browser_style,
        },

        page_action: {
          default_popup: "popup.html",
          browser_style,
        },
      },

      files: {
        "popup.html": popup,
      },
    });

    await extension.startup();

    {
      info("Test navbar browserAction sidebar popup");

      clickBrowserAction(extension);
      let browser = await awaitExtensionPanel(extension);
      await checkPopupBackground(browser, background_check);
      await closeBrowserAction(extension);
    }

    {
      info("Test menu panel browserAction popup");

      let widget = getBrowserActionWidget(extension);
      CustomizableUI.addWidgetToArea(widget.id, getCustomizableUIPanelID());

      clickBrowserAction(extension);
      let browser = await awaitExtensionPanel(extension);
      await checkPopupBackground(browser, background_check);
      await closeBrowserAction(extension);
    }

    {
      info("Test pageAction popup");

      clickPageAction(extension);
      let browser = await awaitExtensionPanel(extension);
      await checkPopupBackground(browser, background_check);
      await closePageAction(extension);
    }

    await extension.unload();
  }
});
