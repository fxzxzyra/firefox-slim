/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// Test whether a visit information is annotated correctly when picking a result.

const { VISIT_SOURCE_ORGANIC, VISIT_SOURCE_BOOKMARKED, VISIT_SOURCE_SEARCHED } =
  PlacesUtils.history;

/**
 * To be used before checking database contents when they depend on a visit
 * being added to History.
 *
 * @param {string} href the page to await notifications for.
 */
async function waitForVisitNotification(href) {
  await PlacesTestUtils.waitForNotification("page-visited", events =>
    events.some(e => e.url === href)
  );
}

async function assertDatabaseAndGetFrecency({ targetURL, expected }) {
  const placesId = await PlacesTestUtils.getDatabaseValue("moz_places", "id", {
    url: targetURL,
  });
  const db = await PlacesUtils.promiseDBConnection();
  const rows = await db.execute(
    "SELECT source FROM moz_historyvisits WHERE place_id = :place_id AND source = :source",
    {
      place_id: placesId,
      source: expected.source,
    }
  );
  Assert.equal(rows.length, 1);
  const frecency = await PlacesTestUtils.getDatabaseValue(
    "moz_places",
    "frecency",
    { url: targetURL }
  );
  Assert.greater(frecency, 0, "Frecency is non-zero ");
  return frecency;
}

function registerProvider(payload) {
  const provider = new UrlbarTestUtils.TestProvider({
    results: [
      new UrlbarResult({
        type: UrlbarShared.RESULT_TYPE.URL,
        source: UrlbarShared.RESULT_SOURCE.SEARCH,
        payload,
      }),
    ],
    priority: Infinity,
  });
  let providersManager = ProvidersManager.getInstanceForSap("urlbar");
  providersManager.registerProvider(provider);
  return provider;
}

async function pickResult({ input, payloadURL, redirectTo }) {
  const destinationURL = redirectTo || payloadURL;
  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: input,
    fireInputEvent: true,
  });

  const result = await UrlbarTestUtils.getDetailsOfResultAt(window, 0);
  Assert.equal(result.url, payloadURL);
  UrlbarTestUtils.setSelectedRowIndex(window, 0);

  info("Show result and wait for loading");
  const onLoad = BrowserTestUtils.browserLoaded(
    gBrowser.selectedBrowser,
    false,
    destinationURL
  );
  EventUtils.synthesizeKey("KEY_Enter");
  await onLoad;
}

add_setup(async function () {
  await PlacesUtils.history.clear();
  await PlacesUtils.bookmarks.eraseEverything();
  registerCleanupFunction(async () => {
    await PlacesUtils.history.clear();
    await PlacesUtils.bookmarks.eraseEverything();
  });
});

add_task(async function basic() {
  const testData = [
    {
      description: "Bookmarked result",
      input: "exa",
      payload: {
        url: "https://example.com/",
      },
      bookmarks: [
        {
          parentGuid: PlacesUtils.bookmarks.toolbarGuid,
          url: Services.io.newURI("https://example.com/"),
          title: "test bookmark",
        },
      ],
      expected: {
        source: VISIT_SOURCE_BOOKMARKED,
      },
    },
    {
      description: "Organic result",
      input: "exa",
      payload: {
        url: "https://example.com/",
      },
      expected: {
        source: VISIT_SOURCE_ORGANIC,
      },
    },
  ];

  const databaseResults = [];
  for (const { description, input, payload, bookmarks, expected } of testData) {
    info(description);
    const provider = registerProvider(payload);

    for (const bookmark of bookmarks || []) {
      await PlacesUtils.bookmarks.insert(bookmark);
    }

    await BrowserTestUtils.withNewTab("about:blank", async () => {
      info("Pick result");
      let promiseVisited = waitForVisitNotification(payload.url);
      await pickResult({ input, payloadURL: payload.url });
      await promiseVisited;
      info("Check database");
      let frecency = await assertDatabaseAndGetFrecency({
        targetURL: payload.url,
        expected,
      });
      databaseResults.push({ frecency });
    });

    ProvidersManager.getInstanceForSap("urlbar").unregisterProvider(provider);
    await PlacesUtils.history.clear();
    await PlacesUtils.bookmarks.eraseEverything();
  }

  Assert.equal(
    databaseResults[0].frecency,
    databaseResults[1].frecency,
    "Typed organic and bookmarked visits have the same frecency."
  );
});

add_task(async function redirection() {
  const redirectTo = "https://example.com/";
  const payload = {
    url: "https://example.com/browser/browser/components/urlbar/tests/browser/redirect_to.sjs?/",
  };
  const input = "exa";
  const provider = registerProvider(payload);

  await BrowserTestUtils.withNewTab("about:blank", async () => {
    info("Pick result");
    let promises = [
      waitForVisitNotification(payload.url),
      waitForVisitNotification(redirectTo),
    ];
    await pickResult({ input, payloadURL: payload.url, redirectTo });
    await Promise.all(promises);

    info("Check database");
    let frecency1 = await assertDatabaseAndGetFrecency({
      targetURL: payload.url,
      expected: {
        source: VISIT_SOURCE_ORGANIC,
      },
    });
    let frecency2 = await assertDatabaseAndGetFrecency({
      targetURL: redirectTo,
      expected: {
        source: VISIT_SOURCE_ORGANIC,
      },
    });
    Assert.less(
      frecency1,
      frecency2,
      "The redirect destination ranks above the redirecting source."
    );
  });

  await PlacesUtils.history.clear();
  await PlacesUtils.bookmarks.eraseEverything();
  ProvidersManager.getInstanceForSap("urlbar").unregisterProvider(provider);
});

add_task(async function search() {
  const originalDefaultEngine = await SearchService.getDefault();
  await SearchTestUtils.installSearchExtension({
    name: "test engine",
    keyword: "@test",
  });

  const windowURL = "https://example.com/?q=newwindow";
  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: "@test newwindow",
    fireInputEvent: true,
  });
  const visited = waitForVisitNotification(windowURL);
  const opened = BrowserTestUtils.waitForNewWindow({ url: windowURL });
  EventUtils.synthesizeMouseAtCenter(gURLBar.goButton, { shiftKey: true });
  const win = await opened;
  try {
    await visited;
    await assertDatabaseAndGetFrecency({
      targetURL: windowURL,
      expected: { source: VISIT_SOURCE_SEARCHED },
    });
  } finally {
    await BrowserTestUtils.closeWindow(win);
    await PlacesUtils.history.clear();
  }

  const testData = [
    {
      description: "Searched result",
      input: "@test abc",
      resultURL: "https://example.com/?q=abc",
      expected: {
        source: VISIT_SOURCE_SEARCHED,
      },
    },
    {
      description: "Searched bookmarked result",
      input: "@test abc",
      resultURL: "https://example.com/?q=abc",
      bookmarks: [
        {
          parentGuid: PlacesUtils.bookmarks.toolbarGuid,
          url: Services.io.newURI("https://example.com/?q=abc"),
          title: "test bookmark",
        },
      ],
      expected: {
        source: VISIT_SOURCE_BOOKMARKED,
      },
    },
  ];

  for (const {
    description,
    input,
    resultURL,
    bookmarks,
    expected,
  } of testData) {
    info(description);
    await BrowserTestUtils.withNewTab("about:blank", async () => {
      for (const bookmark of bookmarks || []) {
        await PlacesUtils.bookmarks.insert(bookmark);
      }

      await UrlbarTestUtils.promiseAutocompleteResultPopup({
        window,
        value: input,
      });
      const onLoad = BrowserTestUtils.browserLoaded(
        gBrowser.selectedBrowser,
        false,
        resultURL
      );
      let promiseVisited = waitForVisitNotification(resultURL);
      EventUtils.synthesizeKey("KEY_Enter");
      await onLoad;
      await promiseVisited;
      let frecency1 = await assertDatabaseAndGetFrecency({
        targetURL: resultURL,
        expected,
      });

      // Open another URL to check whther the source is not inherited.
      const payload = { url: "https://example.com/" };
      const provider = registerProvider(payload);
      promiseVisited = waitForVisitNotification(payload.url);
      await pickResult({ input, payloadURL: payload.url });
      await promiseVisited;
      let frecency2 = await assertDatabaseAndGetFrecency({
        targetURL: payload.url,
        expected: {
          source: VISIT_SOURCE_ORGANIC,
        },
      });

      if (expected.source === VISIT_SOURCE_SEARCHED) {
        Assert.less(
          frecency1,
          frecency2,
          "Frecency of searched result is less than organic result."
        );
      } else if (expected.source === VISIT_SOURCE_BOOKMARKED) {
        Assert.equal(
          frecency1,
          frecency2,
          "Frecency of bookmarked result is equal to organic result."
        );
      }

      ProvidersManager.getInstanceForSap("urlbar").unregisterProvider(provider);

      await PlacesUtils.history.clear();
      await PlacesUtils.bookmarks.eraseEverything();
    });
  }

  await SearchService.setDefault(
    originalDefaultEngine,
    SearchService.CHANGE_REASON.UNKNOWN
  );
});
