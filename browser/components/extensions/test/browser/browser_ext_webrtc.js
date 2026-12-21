"use strict";

const { PermissionTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PermissionTestUtils.sys.mjs"
);

add_setup(async function () {
  // media.navigator.streams.fake avoids needing a real microphone, and is what
  // makes WebRTCParent.checkOSPermission skip the macOS camera/microphone
  // authorization check, which can never succeed in automation.
  await SpecialPowers.pushPrefEnv({
    set: [
      ["media.navigator.permission.fake", true],
      ["media.navigator.streams.fake", true],
    ],
  });
});

add_task(async function test_background_request() {
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {},
    async background() {
      browser.test.onMessage.addListener(async msg => {
        if (msg.type != "testGUM") {
          browser.test.fail("unknown message");
        }

        await browser.test.assertRejects(
          navigator.mediaDevices.getUserMedia({ audio: true }),
          /The request is not allowed/,
          "Calling gUM in background pages throws an error"
        );
        browser.test.notifyPass("done");
      });
    },
  });

  await extension.startup();

  let policy = WebExtensionPolicy.getByID(extension.id);
  let principal = policy.extension.principal;
  // Add a permission for the extension to make sure that we throw even
  // if permission was given.
  PermissionTestUtils.add(principal, "microphone", Services.perms.ALLOW_ACTION);

  let finished = extension.awaitFinish("done");
  extension.sendMessage({ type: "testGUM" });
  await finished;

  PermissionTestUtils.remove(principal, "microphone");
  await extension.unload();
});

let scriptPage = url =>
  `<html><head><meta charset="utf-8"><script src="${url}"></script></head><body>${url}</body></html>`;

add_task(async function test_popup_request() {
  let extension = ExtensionTestUtils.loadExtension({
    manifest: {
      browser_action: {
        default_popup: "popup.html",
        browser_style: true,
      },
    },

    files: {
      "popup.html": scriptPage("popup.js"),
      "popup.js": function () {
        browser.test
          .assertRejects(
            navigator.mediaDevices.getUserMedia({ audio: true }),
            /The request is not allowed/,
            "Calling gUM in popup pages without permission throws an error"
          )
          .then(function () {
            browser.test.notifyPass("done");
          });
      },
    },
  });

  await extension.startup();
  clickBrowserAction(extension);
  await extension.awaitFinish("done");
  await extension.unload();

  extension = ExtensionTestUtils.loadExtension({
    manifest: {
      // Use the same url for background page and browserAction popup,
      // to double-check that the page url is not being used to decide
      // if webRTC requests should be allowed or not.
      background: { page: "page.html" },
      browser_action: {
        default_popup: "page.html",
        browser_style: true,
      },
    },

    files: {
      "page.html": scriptPage("page.js"),
      "page.js": async function () {
        const isBackgroundPage =
          window == (await browser.runtime.getBackgroundPage());

        if (isBackgroundPage) {
          await browser.test.assertRejects(
            navigator.mediaDevices.getUserMedia({ audio: true }),
            /The request is not allowed/,
            "Calling gUM in background pages throws an error"
          );
        } else {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
            });
            browser.test.assertEq(
              "live",
              stream.getAudioTracks()[0].readyState,
              "The permitted popup captures audio"
            );
            const stopped = new Promise(resolve => {
              browser.test.onMessage.addListener(message => {
                if (message == "stop-capture") {
                  stream.getTracks().forEach(track => track.stop());
                  resolve();
                }
              });
            });
            browser.test.sendMessage("capture-started", true);
            await stopped;
            browser.test.assertTrue(
              stream.getTracks().every(track => track.readyState == "ended"),
              "Stopping capture ends every track"
            );
            browser.test.notifyPass("done");
          } catch (err) {
            browser.test.fail(`Failed with error ${err.message}`);
            browser.test.sendMessage("capture-started", false);
            browser.test.notifyFail("done");
          }
        }
      },
    },
  });

  // Add a permission for the extension to make sure that we throw even
  // if permission was given.
  await extension.startup();

  let policy = WebExtensionPolicy.getByID(extension.id);
  let principal = policy.extension.principal;

  PermissionTestUtils.add(principal, "microphone", Services.perms.ALLOW_ACTION);
  const popupURL = policy.extension.baseURI.resolve("page.html");
  const hasMicrophoneStream = () =>
    webrtcUI.getActiveStreams(false, true, false).some(s => s.uri == popupURL);
  try {
    const started = extension.awaitMessage("capture-started");
    clickBrowserAction(extension);
    if (await started) {
      await TestUtils.waitForCondition(
        hasMicrophoneStream,
        "The popup capture is registered in WebRTC sharing state"
      );
      extension.sendMessage("stop-capture");
    }
    await extension.awaitFinish("done");
    await TestUtils.waitForCondition(
      () => !hasMicrophoneStream(),
      "Stopping the popup capture clears WebRTC sharing state"
    );
  } finally {
    PermissionTestUtils.remove(principal, "microphone");
    await extension.unload();
  }
});
