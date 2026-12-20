/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

ChromeUtils.defineESModuleGetters(this, {
  ConfigSearchEngine:
    "moz-src:///toolkit/components/search/ConfigSearchEngine.sys.mjs",
  SearchTestUtils: "resource://testing-common/SearchTestUtils.sys.mjs",
});

SearchTestUtils.init(this);

const SERVICE_EVENT_TYPE = "ContentSearchService";
const CLIENT_EVENT_TYPE = "ContentSearchClient";

var arrayBufferIconTested = false;
var plainURIIconTested = false;

function sendEventToContent(browser, data) {
  return SpecialPowers.spawn(
    browser,
    [CLIENT_EVENT_TYPE, data],
    (eventName, eventData) => {
      content.dispatchEvent(
        new content.CustomEvent(eventName, {
          detail: Cu.cloneInto(eventData, content),
        })
      );
    }
  );
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.search.separatePrivateDefault.featureGate", true],
      ["browser.search.separatePrivateDefault.enabled", true],
    ],
  });

  await SearchTestUtils.installOpenSearchEngine({
    url: "chrome://mochitests/content/browser/browser/components/search/test/browser/testEngine.xml",
    setAsDefault: true,
  });

  await SearchTestUtils.installOpenSearchEngine({
    url: "chrome://mochitests/content/browser/browser/components/search/test/browser/testEngine_diacritics.xml",
    setAsDefaultPrivate: true,
  });

  await SearchTestUtils.installOpenSearchEngine({
    url: getRootDirectory(gTestPath) + "testEngine_chromeicon.xml",
  });

  // Install a WebExtension based engine to allow testing passing of plain
  // URIs (moz-extension://) to the content process.
  await SearchTestUtils.installSearchExtension({
    icons: {
      16: "favicon.ico",
    },
  });
});

add_task(async function test_selected_engine_icon_payloads() {
  const { browser } = await addTab();
  const originalEngine = await SearchService.getDefault();
  try {
    for (const engine of [
      originalEngine,
      SearchService.getEngineByName("FooChromeIcon"),
    ]) {
      if ((await SearchService.getDefault()) !== engine) {
        await changeEngine(browser, "setDefault", engine, "CurrentEngine");
      }
      await checkEngineReply(browser, engine, false);
    }
    ok(arrayBufferIconTested, "ArrayBuffer icon data was checked");
    ok(plainURIIconTested, "Plain URI icon data was checked");
  } finally {
    if ((await SearchService.getDefault()) !== originalEngine) {
      await changeEngine(
        browser,
        "setDefault",
        originalEngine,
        "CurrentEngine"
      );
    }
  }
});

add_task(async function test_default_engine_notifications() {
  const { browser } = await addTab();
  const originalEngine = await SearchService.getDefault();
  try {
    await changeEngine(
      browser,
      "setDefault",
      SearchService.getEngineByName("FooChromeIcon"),
      "CurrentEngine"
    );
  } finally {
    await changeEngine(browser, "setDefault", originalEngine, "CurrentEngine");
  }
});

add_task(async function test_private_engine_notifications_and_reply() {
  const originalEngine = await SearchService.getDefaultPrivate();
  const win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  try {
    const { browser } = await addTab(win);
    await checkEngineReply(browser, originalEngine, true);
    try {
      const engine = SearchService.getEngineByName("FooChromeIcon");
      await changeEngine(
        browser,
        "setDefaultPrivate",
        engine,
        "CurrentPrivateEngine"
      );
      await checkEngineReply(browser, engine, true);
    } finally {
      await changeEngine(
        browser,
        "setDefaultPrivate",
        originalEngine,
        "CurrentPrivateEngine"
      );
    }
  } finally {
    await BrowserTestUtils.closeWindow(win);
  }
});

add_task(async function test_invalid_engine_icon_falls_back() {
  const { browser } = await addTab();
  const originalEngine = await SearchService.getDefault();
  const engine = await SearchTestUtils.installOpenSearchEngine({
    url: getRootDirectory(gTestPath) + "contentSearchBadImage.xml",
  });
  try {
    await changeEngine(browser, "setDefault", engine, "CurrentEngine");
    const expected = await constructEngineObj(engine);
    Assert.equal(
      expected.iconData,
      "chrome://browser/skin/search-engine-placeholder.png",
      "An invalid icon uses the placeholder"
    );
    await checkEngineReply(browser, engine, false);
  } finally {
    await changeEngine(browser, "setDefault", originalEngine, "CurrentEngine");
  }
});

add_task(async function test_handoff_search_mode_preferences() {
  const { browser } = await addTab();
  await SpecialPowers.pushPrefEnv({
    set: [
      ["keyword.enabled", true],
      ["browser.urlbar.suggest.searches", true],
    ],
  });
  try {
    const reply = await waitForTestMsg(browser, "HandoffSearchModePrefs");
    await sendEventToContent(browser, { type: "GetHandoffSearchModePrefs" });
    checkMsg(await reply.donePromise, {
      type: "HandoffSearchModePrefs",
      data: false,
    });

    const changed = await waitForTestMsg(browser, "HandoffSearchModePrefs");
    await SpecialPowers.pushPrefEnv({
      set: [["browser.urlbar.suggest.searches", false]],
    });
    try {
      checkMsg(await changed.donePromise, {
        type: "HandoffSearchModePrefs",
        data: true,
      });
    } finally {
      await SpecialPowers.popPrefEnv();
    }
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});

async function changeEngine(browser, setter, engine, notification) {
  const reply = await waitForTestMsg(browser, notification);
  await SearchService[setter](engine, SearchService.CHANGE_REASON.UNKNOWN);
  checkMsg(await reply.donePromise, {
    type: notification,
    data: await constructEngineObj(engine),
  });
}

async function checkEngineReply(browser, engine, isPrivateEngine) {
  const reply = await waitForTestMsg(browser, "Engine");
  await sendEventToContent(browser, { type: "GetEngine" });
  checkMsg(await reply.donePromise, {
    type: "Engine",
    data: { isPrivateEngine, engine: await constructEngineObj(engine) },
  });
}

async function addTab(win = window) {
  const tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser: win.gBrowser,
    url: "about:privatebrowsing",
  });
  registerCleanupFunction(() => {
    if (tab.isConnected) {
      win.gBrowser.removeTab(tab);
    }
  });
  const browser = tab.linkedBrowser;
  // Wait for the page's initial engine reply before sending test requests.
  await SpecialPowers.spawn(browser, [], async () => {
    const ui = content.document.querySelector("content-search-handoff-ui");
    await ui.updateComplete;
    await ContentTaskUtils.waitForCondition(() =>
      content.document.body.style.getPropertyValue(
        "--content-search-engine-icon"
      )
    );
  });
  return { browser };
}

function buffersEqual(actualArrayBuffer, expectedArrayBuffer) {
  let expectedView = new Int8Array(expectedArrayBuffer);
  let actualView = new Int8Array(actualArrayBuffer);
  for (let i = 0; i < expectedView.length; i++) {
    if (actualView[i] != expectedView[i]) {
      return false;
    }
  }
  return true;
}

function arrayBufferEqual(actualArrayBuffer, expectedArrayBuffer) {
  ok(actualArrayBuffer instanceof ArrayBuffer, "Actual value is ArrayBuffer.");
  ok(
    expectedArrayBuffer instanceof ArrayBuffer,
    "Expected value is ArrayBuffer."
  );
  Assert.equal(
    actualArrayBuffer.byteLength,
    expectedArrayBuffer.byteLength,
    "Array buffers have the same length."
  );
  ok(
    buffersEqual(actualArrayBuffer, expectedArrayBuffer),
    "Buffers are equal."
  );
}

function checkArrayBuffers(actual, expected) {
  if (actual instanceof ArrayBuffer) {
    arrayBufferEqual(actual, expected);
  }
  if (typeof actual == "object") {
    for (let i in actual) {
      checkArrayBuffers(actual[i], expected[i]);
    }
  }
}

function checkMsg(actualMsg, expectedMsgData) {
  SimpleTest.isDeeply(actualMsg, expectedMsgData, "Checking message");

  // Engines contain ArrayBuffers which we have to compare byte by byte and
  // not as Objects (like SimpleTest.isDeeply does).
  checkArrayBuffers(actualMsg, expectedMsgData);
}

async function waitForTestMsg(browser, type) {
  // We call SpecialPowers.spawn twice because we must let the first one
  // complete so that the listener is added before we return from this function.
  // In the second one, we wait for the signal that the expected message has
  // been received.
  await SpecialPowers.spawn(
    browser,
    [SERVICE_EVENT_TYPE, type],
    async (childEvent, childType) => {
      function listener(event) {
        if (event.detail.type != childType) {
          return;
        }

        content.eventDetails = event.detail;
        content.removeEventListener(childEvent, listener, true);
      }
      // Ensure any previous details are cleared, so that we don't
      // get the wrong ones by mistake.
      content.eventDetails = undefined;
      content.addEventListener(childEvent, listener, true);
    }
  );

  let donePromise = SpecialPowers.spawn(browser, [type], async childType => {
    await ContentTaskUtils.waitForCondition(
      () => {
        return !!content.eventDetails;
      },
      "Expected " + childType + " event"
    );
    return content.eventDetails;
  });

  return { donePromise };
}

async function constructEngineObj(engine) {
  let uriFavicon = await engine.getIconURL(16);
  return {
    name: engine.name,
    iconData: await iconDataFromURI(uriFavicon),
    isConfigEngine: engine instanceof ConfigSearchEngine,
  };
}

async function iconDataFromURI(uri) {
  if (!uri) {
    return "chrome://browser/skin/search-engine-placeholder.png";
  }

  if (!uri.startsWith("data:") && !uri.startsWith("blob:")) {
    plainURIIconTested = true;
    return uri;
  }

  try {
    const response = await fetch(uri);
    const mimeType = response.headers.get("Content-Type") || "";
    const data = await response.arrayBuffer();
    arrayBufferIconTested = true;
    return { icon: data, mimeType };
  } catch (err) {
    console.error("Fetch error: ", err);
    return "chrome://browser/skin/search-engine-placeholder.png";
  }
}
