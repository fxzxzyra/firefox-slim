"use strict";

loadTestSubscript("head_browserAction.js");

add_task(async function testPageActionPopupResize() {
  let browser;

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      page_action: {
        default_popup: "popup.html",
        browser_style: true,
      },
    },
    background: function () {
      browser.tabs.query({ active: true, currentWindow: true }, tabs => {
        const tabId = tabs[0].id;

        browser.pageAction.show(tabId).then(() => {
          browser.test.sendMessage("action-shown");
        });
      });
    },

    files: {
      "popup.html": `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div></div></body></html>`,
    },
  });

  await extension.startup();
  await extension.awaitMessage("action-shown");

  clickPageAction(extension, window);

  browser = await awaitExtensionPanel(extension);

  await checkPopupViewport(browser);

  await extension.unload();
});

add_task(async function testPageActionPopupReflow() {
  let browser;

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      page_action: {
        default_popup: "popup.html",
        browser_style: true,
      },
    },
    background: function () {
      browser.tabs.query({ active: true, currentWindow: true }, tabs => {
        const tabId = tabs[0].id;

        browser.pageAction.show(tabId).then(() => {
          browser.test.sendMessage("action-shown");
        });
      });
    },

    files: {
      "popup.html": `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
        <body>
          The quick mauve fox jumps over the opalescent toad, with its glowing
          eyes, and its vantablack mouth, and its bottomless chasm where you
          would hope to find a heart, that looks straight into the deepest
          pits of hell. The fox shivers, and cowers, and tries to run, but
          the toad is utterly without pity. It turns, ever so slightly...
        </body>
      </html>`,
    },
  });

  await extension.startup();
  await extension.awaitMessage("action-shown");

  clickPageAction(extension, window);

  browser = await awaitExtensionPanel(extension);

  await SpecialPowers.spawn(browser, [], () => {
    content.document.body.style.margin = "0";
    content.document.body.style.fontSize = "18px";
  });
  const before = await promiseContentDimensions(browser);
  await SpecialPowers.spawn(browser, [], () => {
    content.document.body.style.fontSize = "36px";
  });
  const after = await promiseContentDimensions(browser);
  Assert.equal(
    after.window.innerWidth,
    before.window.innerWidth,
    "Font reflow preserves the host width"
  );
  Assert.equal(
    after.window.innerHeight,
    before.window.innerHeight,
    "Font reflow preserves the host height"
  );
  Assert.equal(
    after.body.scrollWidth,
    after.body.clientWidth,
    "Text wraps within the sidebar viewport"
  );
  const textHeight = await SpecialPowers.spawn(browser, [], () => {
    const range = content.document.createRange();
    range.selectNodeContents(content.document.body);
    return range.getBoundingClientRect().height;
  });
  Assert.greater(textHeight, 36, "Text reflows into multiple lines");

  await extension.unload();
});
