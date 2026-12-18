/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

add_task(async function exposure_results() {
  const { NONE, SHOWN, HIDDEN } = UrlbarShared.EXPOSURE_TELEMETRY;
  const provider = registerBasicTestProvider(
    [],
    null,
    UrlbarShared.PROVIDER_TYPE.PROFILE
  );
  registerCleanupFunction(() => {
    Services.prefs.clearUserPref("browser.urlbar.exposureResults");
    Services.prefs.clearUserPref("browser.urlbar.showExposureResults");
  });

  const cases = [
    {
      types: "history",
      shown: true,
      maxResults: 10,
      expected: [["History", SHOWN], ["Bookmark", NONE], ["Other", NONE]],
    },
    {
      types: "search_suggest",
      shown: true,
      maxResults: 10,
      expected: [["History", NONE], ["Bookmark", NONE], ["Other", NONE]],
    },
    {
      types: "history",
      shown: false,
      maxResults: 1,
      expected: [["History", HIDDEN], ["Bookmark", NONE]],
    },
    {
      types: "history,bookmark",
      shown: false,
      maxResults: 1,
      expected: [["History", HIDDEN], ["Bookmark", HIDDEN], ["Other", NONE]],
    },
  ];

  for (const test of cases) {
    info(JSON.stringify(test));
    UrlbarPrefs.set("exposureResults", test.types);
    UrlbarPrefs.set("showExposureResults", test.shown);
    provider.results = [
      ["History", UrlbarShared.RESULT_SOURCE.HISTORY, UrlbarShared.RESULT_TYPE.URL],
      ["Bookmark", UrlbarShared.RESULT_SOURCE.BOOKMARKS, UrlbarShared.RESULT_TYPE.URL],
      ["Other", UrlbarShared.RESULT_SOURCE.TABS, UrlbarShared.RESULT_TYPE.TAB_SWITCH],
    ].map(([title, source, type]) => new UrlbarResult({
      type,
      source,
      payload: { title, url: `https://${title.toLowerCase()}.example/` },
    }));
    const context = createContext("example", {
      isPrivate: false,
      maxResults: test.maxResults,
      providers: [provider.name],
    });
    const controller = UrlbarTestUtils.mockChildController();
    await controller.startQuery(context);
    Assert.deepEqual(
      context.results.map(result => [result.payload.title, result.exposureTelemetry]),
      test.expected,
      "Exposure matching and hidden result limits work for retained providers"
    );
  }
});
