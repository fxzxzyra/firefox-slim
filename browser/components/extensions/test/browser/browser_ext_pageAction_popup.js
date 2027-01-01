"use strict";

PromiseTestUtils.allowMatchingRejectionsGlobally(/packaging errors/);

add_task(async function testPageActionPopup() {
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "http://example.com/"
  );

  let scriptPage = url =>
    `<html><head><meta charset="utf-8"><script src="${url}"></script></head></html>`;

  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      background: {
        page: "data/background.html",
      },
      page_action: {
        default_popup: "popup-a.html",
      },
    },

    files: {
      "popup-a.html": scriptPage("popup-a.js"),
      "popup-a.js": function () {
        window.onload = () => {
          let background = window.getComputedStyle(
            document.body
          ).backgroundColor;
          browser.test.assertEq("rgba(0, 0, 0, 0)", background);
          browser.runtime.sendMessage("from-popup-a");
        };
        browser.runtime.onMessage.addListener(msg => {
          if (msg == "close-popup") {
            window.close();
          }
        });
      },

      "data/popup-b.html": scriptPage("popup-b.js"),
      "data/popup-b.js": function () {
        browser.runtime.sendMessage("from-popup-b");
      },

      "data/background.html": scriptPage("background.js"),

      "data/background.js": async function () {
        let tabId;

        let sendClick;
        let tests = [
          () => {
            sendClick({ expectEvent: false, expectPopup: "a" });
          },
          () => {
            sendClick({ expectEvent: false, expectPopup: "a" });
          },
          () => {
            browser.pageAction.setPopup({ tabId, popup: "popup-b.html" });
            sendClick({ expectEvent: false, expectPopup: "b" });
          },
          () => {
            sendClick({ expectEvent: false, expectPopup: "b" });
          },
          () => {
            sendClick({
              expectEvent: true,
              expectPopup: "b",
              middleClick: true,
            });
          },
          () => {
            browser.pageAction.setPopup({ tabId, popup: "" });
            sendClick({ expectEvent: true, expectPopup: null });
          },
          () => {
            sendClick({ expectEvent: true, expectPopup: null });
          },
          () => {
            browser.pageAction.setPopup({ tabId, popup: "/popup-a.html" });
            sendClick({
              expectEvent: false,
              expectPopup: "a",
              runNextTest: true,
            });
          },
          () => {
            browser.test.sendMessage("next-test", { expectClosed: true });
          },
          () => {
            sendClick({
              expectEvent: false,
              expectPopup: "a",
              runNextTest: true,
            });
          },
          () => {
            browser.test.sendMessage("next-test", { closeOnTabSwitch: true });
          },
        ];

        let expect = {};
        sendClick = ({
          expectEvent,
          expectPopup,
          runNextTest,
          middleClick,
        }) => {
          expect = { event: expectEvent, popup: expectPopup, runNextTest };

          browser.test.sendMessage("send-click", {
            button: middleClick ? 1 : 0,
            expectPopup,
          });
        };

        browser.runtime.onMessage.addListener(msg => {
          if (msg == "close-popup") {
            return;
          } else if (expect.popup) {
            browser.test.assertEq(
              msg,
              `from-popup-${expect.popup}`,
              "expected popup opened"
            );
          } else {
            browser.test.fail(`unexpected popup: ${msg}`);
          }

          expect.popup = null;
          if (expect.runNextTest) {
            expect.runNextTest = false;
            tests.shift()();
          } else {
            browser.test.sendMessage("next-test");
          }
        });

        browser.pageAction.onClicked.addListener((tab, info) => {
          if (expect.event) {
            browser.test.succeed("expected click event received");
          } else {
            browser.test.fail("unexpected click event");
          }
          expect.event = false;

          if (info.button == 1) {
            browser.pageAction.openPopup();
            return;
          }

          browser.test.sendMessage("next-test");
        });

        browser.test.onMessage.addListener(msg => {
          if (msg == "close-popup") {
            browser.runtime.sendMessage("close-popup");
            return;
          }

          if (msg != "next-test") {
            browser.test.fail("Expecting 'next-test' message");
          }

          if (expect.event) {
            browser.test.fail(
              "Expecting click event before next test but none occurred"
            );
          }

          if (expect.popup) {
            browser.test.fail(
              "Expecting popup before next test but none were shown"
            );
          }

          if (tests.length) {
            let test = tests.shift();
            test();
          } else {
            browser.test.notifyPass("pageaction-tests-done");
          }
        });

        let [tab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        tabId = tab.id;

        await browser.pageAction.show(tabId);
        browser.test.sendMessage("next-test");
      },
    },
  });

  let opened;
  extension.onMessage("send-click", ({ button, expectPopup }) => {
    opened = expectPopup ? awaitExtensionPanel(extension) : null;
    clickPageAction(extension, window, { button });
  });

  extension.onMessage("next-test", async function (expecting = {}) {
    if (opened) {
      let browser = await opened;
      opened = null;
      Assert.ok(getPageActionPopup(extension).contains(browser));
      if (expecting.expectClosed) {
        extension.sendMessage("close-popup");
      } else if (expecting.closeOnTabSwitch) {
        Assert.notEqual(tab, gBrowser.tabs[0]);
        await BrowserTestUtils.switchTab(gBrowser, gBrowser.tabs[0]);
      } else {
        await closePageAction(extension);
      }
      await TestUtils.waitForCondition(
        () => !browser.isConnected,
        "Closing the page action destroys its browser"
      );
      if (expecting.closeOnTabSwitch) {
        await BrowserTestUtils.switchTab(gBrowser, tab);
      }
    }
    Assert.ok(!getPageActionPopup(extension));
    let { views } = WebExtensionPolicy.getByID(extension.id).extension;
    await TestUtils.waitForCondition(
      () => views.size == 1,
      "Only the extension background page remains"
    );
    extension.sendMessage("next-test");
  });

  await extension.startup();
  await extension.awaitFinish("pageaction-tests-done");

  let button = await getPageActionButton(extension);
  Assert.ok(button, "The page action is still registered");
  await extension.unload();
  Assert.ok(!button.isConnected, "Unloading removes the page action button");
  Assert.ok(!getPageActionPopup(extension));

  BrowserTestUtils.removeTab(tab);
});

add_task(async function testPageActionSecurity() {
  const URL = "chrome://browser/content/browser.xhtml";

  let apis = ["browser_action", "page_action"];

  for (let api of apis) {
    info(`TEST ${api} icon url: ${URL}`);

    let messages = [/Access to restricted URI denied/];

    let waitForConsole = new Promise(resolve => {
      // Not necessary in browser-chrome tests, but monitorConsole gripes
      // if we don't call it.
      SimpleTest.waitForExplicitFinish();

      SimpleTest.monitorConsole(resolve, messages);
    });

    let extension = ExtensionTestUtils.loadExtension({
      manifest: {
        [api]: { default_popup: URL },
      },
    });

    await Assert.rejects(
      extension.startup(),
      /startup failed/,
      "Manifest rejected"
    );

    SimpleTest.endMonitorConsole();
    await waitForConsole;
  }
});

add_task(forceGC);
