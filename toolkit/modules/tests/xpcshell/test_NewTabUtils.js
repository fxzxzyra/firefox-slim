/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

const { NewTabUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/NewTabUtils.sys.mjs"
);
const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);
const { PlacesUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesUtils.sys.mjs"
);

// 0 days ago, 1 visit. This is to mimic the expectation of the original test,
// which is that a single visit should not be filtered when running tests.
const FRECENCY_THRESHOLD = PlacesUtils.history.pageFrecencyThreshold(
  0,
  1,
  false
);

// const SEARCH_SHORTCUTS_EXPERIMENT_PREF =
//   "browser.newtabpage.activity-stream.improvesearch.topSiteSearchShortcuts";
// Services.prefs.setBoolPref(SEARCH_SHORTCUTS_EXPERIMENT_PREF, false);

// use time at the start of the tests, changing it inside timeDaysAgo()
// may cause tiny time differences, which break expected sql ordering
const TIME_NOW = new Date().getTime();

// utility function to compute past timestamp in microseconds
function timeDaysAgo(numDays) {
  return (TIME_NOW - numDays * 24 * 60 * 60 * 1000) * 1000;
}

// tests that timestamp falls within 10 days of now
function isVisitDateOK(timestampMS) {
  let range = 10 * 24 * 60 * 60 * 1000;
  return Math.abs(Date.now() - timestampMS) < range;
}

// a set up function to prep the activity stream provider
function setUpActivityStreamTest() {
  return (async function () {
    await PlacesUtils.history.clear();
    await PlacesUtils.bookmarks.eraseEverything();
    let faviconExpiredPromise = new Promise(resolve => {
      Services.obs.addObserver(resolve, "places-favicons-expired");
    });
    PlacesUtils.favicons.expireAllFavicons();
    await faviconExpiredPromise;
  })();
}

// A small 1x1 test png
const image1x1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVQI12NgAAAAAgAB4iG8MwAAAABJRU5ErkJggg==";

async function getFrecencyForUrl(url) {
  let db = await PlacesUtils.promiseDBConnection();
  let rows = await db.executeCached(
    `
    SELECT frecency
    FROM moz_places
    WHERE url = :url
    `,
    {
      url,
    }
  );
  Assert.equal(rows?.length, 1, "Should have found a result.");
  return rows[0].getResultByName("frecency");
}

add_task(async function extractSite() {
  // All these should extract to the same site
  [
    "mozilla.org",
    "m.mozilla.org",
    "mobile.mozilla.org",
    "www.mozilla.org",
    "www3.mozilla.org",
  ].forEach(host => {
    let url = "http://" + host;
    Assert.equal(
      NewTabUtils.extractSite(url),
      "mozilla.org",
      "extracted same " + host
    );
  });

  // All these should extract to the same subdomain
  ["bugzilla.mozilla.org", "www.bugzilla.mozilla.org"].forEach(host => {
    let url = "http://" + host;
    Assert.equal(
      NewTabUtils.extractSite(url),
      "bugzilla.mozilla.org",
      "extracted eTLD+2 " + host
    );
  });

  // All these should not extract to the same site
  [
    "bugzilla.mozilla.org",
    "bug123.bugzilla.mozilla.org",
    "too.many.levels.bugzilla.mozilla.org",
    "m2.mozilla.org",
    "mobile30.mozilla.org",
    "ww.mozilla.org",
    "ww2.mozilla.org",
    "wwwww.mozilla.org",
    "wwwww50.mozilla.org",
    "wwws.mozilla.org",
    "secure.mozilla.org",
    "secure10.mozilla.org",
    "many.levels.deep.mozilla.org",
    "just.check.in",
    "192.168.0.1",
    "localhost",
  ].forEach(host => {
    let url = "http://" + host;
    Assert.notEqual(
      NewTabUtils.extractSite(url),
      "mozilla.org",
      "extracted diff " + host
    );
  });

  // All these should not extract to the same site
  [
    "about:blank",
    "file:///Users/user/file",
    "chrome://browser/something",
    "ftp://ftp.mozilla.org/",
  ].forEach(url => {
    Assert.notEqual(
      NewTabUtils.extractSite(url),
      "mozilla.org",
      "extracted diff url " + url
    );
  });
});

add_task(async function faviconBytesToDataURI() {
  let tests = [
    [{ favicon: "bar".split("").map(s => s.charCodeAt(0)), mimeType: "foo" }],
    [
      {
        favicon: "bar".split("").map(s => s.charCodeAt(0)),
        mimeType: "foo",
        xxyy: "quz",
      },
    ],
  ];
  let provider = NewTabUtils.activityStreamProvider;

  for (let test of tests) {
    let clone = JSON.parse(JSON.stringify(test));
    delete clone[0].mimeType;
    clone[0].favicon = `data:foo;base64,${btoa("bar")}`;
    let result = provider._faviconBytesToDataURI(test);
    Assert.deepEqual(
      JSON.stringify(clone),
      JSON.stringify(result),
      "favicon converted to data uri"
    );
  }
});

add_task(async function addFavicons() {
  await setUpActivityStreamTest();
  let provider = NewTabUtils.activityStreamProvider;

  // start by passing in a bad uri and check that we get a null favicon back
  let links = [{ url: "mozilla.com" }];
  await provider._addFavicons(links);
  Assert.equal(
    links[0].favicon,
    null,
    "Got a null favicon because we passed in a bad url"
  );
  Assert.equal(
    links[0].mimeType,
    null,
    "Got a null mime type because we passed in a bad url"
  );
  Assert.equal(
    links[0].faviconSize,
    null,
    "Got a null favicon size because we passed in a bad url"
  );

  // now fix the url and try again - this time we get good favicon data back
  // a 1x1 favicon as a data URI of mime type image/png
  const base64URL = image1x1;
  links[0].url = "https://mozilla.com";

  let visit = [
    {
      uri: links[0].url,
      visitDate: timeDaysAgo(0),
      transition: PlacesUtils.history.TRANSITION_TYPED,
    },
  ];
  await PlacesTestUtils.addVisits(visit);

  let faviconData = new Map();
  faviconData.set("https://mozilla.com", `${base64URL}#tippytop`);
  await PlacesTestUtils.addFavicons(faviconData);

  await provider._addFavicons(links);
  Assert.equal(
    links[0].mimeType,
    "image/png",
    "Got the right mime type before deleting it"
  );
  Assert.equal(
    links[0].faviconLength,
    links[0].favicon.length,
    "Got the right length for the byte array"
  );
  Assert.equal(
    provider._faviconBytesToDataURI(links)[0].favicon,
    base64URL,
    "Got the right favicon"
  );
  Assert.equal(
    links[0].faviconSize,
    1,
    "Got the right favicon size (width and height of favicon)"
  );
  Assert.equal(links[0].faviconRef, "tippytop", "Got the favicon url ref");

  // Check with http version of the link that doesn't have its own
  const nonHttps = [{ url: links[0].url.replace("https", "http") }];
  await provider._addFavicons(nonHttps);
  Assert.equal(
    provider._faviconBytesToDataURI(nonHttps)[0].favicon,
    base64URL,
    "Got the same favicon"
  );
  Assert.equal(
    nonHttps[0].faviconLength,
    links[0].faviconLength,
    "Got the same favicon length"
  );
  Assert.equal(
    nonHttps[0].faviconSize,
    links[0].faviconSize,
    "Got the same favicon size"
  );
  Assert.equal(
    nonHttps[0].mimeType,
    links[0].mimeType,
    "Got the same mime type"
  );
});

add_task(async function getRecentBookmarks() {
  await setUpActivityStreamTest();
  const provider = NewTabUtils.activityStreamProvider;
  Assert.deepEqual(await provider.getRecentBookmarks(), [], "No bookmarks yet");

  const day = 24 * 60 * 60;
  const now = Date.now();
  const bookmarks = await PlacesUtils.bookmarks.insertTree({
    guid: PlacesUtils.bookmarks.unfiledGuid,
    children: [
      {
        dateAdded: new Date(now - day * 1000),
        title: "Older bookmark",
        url: "https://older.example.com/",
      },
      {
        dateAdded: new Date(now - 60 * 1000),
        title: "Newer bookmark",
        url: "https://newer.example.com/",
      },
    ],
  });
  Assert.deepEqual(
    await provider.getRecentBookmarks(),
    [],
    "Unvisited bookmarks are excluded"
  );
  for (const bookmark of bookmarks) {
    await PlacesTestUtils.addVisits(bookmark.url);
  }
  await PlacesTestUtils.addVisits("https://unbookmarked.example.com/");

  let links = await provider.getRecentBookmarks();
  Assert.deepEqual(
    links.map(link => link.url),
    [bookmarks[1].url.href, bookmarks[0].url.href],
    "Only visited bookmarks are returned, newest first"
  );
  Assert.equal(links[0].bookmarkGuid, bookmarks[1].guid);
  Assert.equal(links[0].title, bookmarks[1].title);
  Assert.equal(links[0].type, "bookmark");
  Assert.equal(links[0].date_added, bookmarks[1].dateAdded.getTime());

  links = await provider.getRecentBookmarks({ numItems: 1 });
  Assert.deepEqual(
    links.map(link => link.url),
    [bookmarks[1].url.href]
  );
  links = await provider.getRecentBookmarks({ bookmarkSecondsAgo: day / 2 });
  Assert.deepEqual(
    links.map(link => link.url),
    [bookmarks[1].url.href],
    "Recency excludes the older bookmark"
  );

  const blocked = { url: bookmarks[1].url.href };
  registerCleanupFunction(() => NewTabUtils.blockedLinks.unblock(blocked));
  NewTabUtils.blockedLinks.block(blocked);
  links = await provider.getRecentBookmarks({ numItems: 1 });
  Assert.deepEqual(
    links.map(link => link.url),
    [bookmarks[0].url.href],
    "A blocked bookmark does not consume the result limit"
  );
  links = await provider.getRecentBookmarks({
    numItems: 1,
    ignoreBlocked: true,
  });
  Assert.deepEqual(
    links.map(link => link.url),
    [bookmarks[1].url.href],
    "Callers can explicitly include blocked bookmarks"
  );
  NewTabUtils.blockedLinks.unblock(blocked);
});

add_task(async function getTopFrecentSites() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;
  let links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
  });
  Assert.equal(links.length, 0, "empty history yields empty links");

  // add a visit
  let testURI = "http://mozilla.com/";
  await PlacesTestUtils.addVisits(testURI);

  links = await provider.getTopSites();
  Assert.equal(
    links.length,
    0,
    "adding a single visit doesn't exceed default threshold"
  );

  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "adding a visit yields a link");
  Assert.equal(links[0].url, testURI, "added visit corresponds to added url");
});

add_task(
  {
    skip_if: () =>
      AppConstants.MOZ_APP_NAME == "thunderbird" ||
      Services.prefs.getBoolPref(
        "browser.topsites.useRemoteSetting"
      ) /* see bug 1664502 */,
  },
  async function getTopFrecentSites_improveSearch() {
    await setUpActivityStreamTest();
    const SEARCH_SHORTCUTS_EXPERIMENT_PREF =
      "browser.newtabpage.activity-stream.improvesearch.topSiteSearchShortcuts";
    Services.prefs.setBoolPref(SEARCH_SHORTCUTS_EXPERIMENT_PREF, true);

    let testURI = "https://www.amazon.com?search=tv";
    await PlacesTestUtils.addVisits(testURI);

    let provider = NewTabUtils.activityStreamLinks;
    let links = await provider.getTopSites({
      topsiteFrecency: FRECENCY_THRESHOLD,
    });
    Assert.equal(
      links.length,
      1,
      "sanity check that we got the link from top sites"
    );
    Assert.equal(
      links[0].url,
      "https://amazon.com",
      "the amazon site was converted to generic search shortcut site"
    );

    Services.prefs.setBoolPref(SEARCH_SHORTCUTS_EXPERIMENT_PREF, false);
  }
);

add_task(async function getTopFrecentSites_no_dedup() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;
  let links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
  });
  Assert.equal(links.length, 0, "empty history yields empty links");

  // Add a visits in reverse order they will be returned in when not deduped.
  let testURIs = [
    { uri: "http://www.mozilla.com/" },
    { uri: "http://mozilla.com/" },
  ];
  await PlacesTestUtils.addVisits(testURIs);

  links = await provider.getTopSites();
  Assert.equal(
    links.length,
    0,
    "adding a single visit doesn't exceed default threshold"
  );

  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "adding a visit yields a link");
  // Plain domain is returned when deduped.
  Assert.equal(
    links[0].url,
    testURIs[1].uri,
    "added visit corresponds to added url"
  );

  links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
    onePerDomain: false,
  });
  Assert.equal(links.length, 2, "adding a visit yields a link");
  Assert.equal(
    links[0].url,
    testURIs[1].uri,
    "added visit corresponds to added url"
  );
  Assert.equal(
    links[1].url,
    testURIs[0].uri,
    "added visit corresponds to added url"
  );
});

add_task(async function getTopFrecentSites_dedupeWWW() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;

  let links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
  });
  Assert.equal(links.length, 0, "empty history yields empty links");

  // add a visit without www
  let testURI = "http://mozilla.com/";
  await PlacesTestUtils.addVisits(testURI);
  let frecency1 = await getFrecencyForUrl(testURI);

  // add a visit with www
  testURI = "http://www.mozilla.com/";
  await PlacesTestUtils.addVisits(testURI);
  let frecency2 = await getFrecencyForUrl(testURI);

  // Test combined frecency score
  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "adding both www. and no-www. yields one link");
  Assert.equal(
    links[0].frecency,
    frecency1 + frecency2,
    "frecency scores are combined"
  );

  // add another page visit with www and without www
  let noWWW = "http://mozilla.com/page";
  await PlacesTestUtils.addVisits(noWWW);
  let noWWWFrecency = await getFrecencyForUrl(noWWW);
  let withWWW = "http://www.mozilla.com/page";
  await PlacesTestUtils.addVisits(withWWW);
  let withWWWFrecency = await getFrecencyForUrl(withWWW);
  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "adding both www. and no-www. yields one link");
  Assert.equal(
    links[0].frecency,
    noWWWFrecency + withWWWFrecency,
    "frecency scores are combined ignoring extra pages"
  );

  // add another visit with www
  await PlacesTestUtils.addVisits(withWWW);
  withWWWFrecency = await getFrecencyForUrl(withWWW);
  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "still yields one link");
  Assert.equal(links[0].url, withWWW, "more frecent www link is used");
  Assert.equal(
    links[0].frecency,
    noWWWFrecency + withWWWFrecency,
    "frecency scores are combined ignoring extra pages"
  );

  // add a couple more visits to the no-www page
  await PlacesTestUtils.addVisits(noWWW);
  await PlacesTestUtils.addVisits(noWWW);
  noWWWFrecency = await getFrecencyForUrl(noWWW);
  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "still yields one link");
  Assert.equal(links[0].url, noWWW, "now more frecent no-www link is used");
  Assert.equal(
    links[0].frecency,
    noWWWFrecency + withWWWFrecency,
    "frecency scores are combined ignoring extra pages"
  );
});

add_task(async function getTopFrencentSites_maxLimit() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;

  // add many visits
  const MANY_LINKS = 20;
  for (let i = 0; i < MANY_LINKS; i++) {
    let testURI = `http://mozilla${i}.com`;
    await PlacesTestUtils.addVisits(testURI);
  }

  let links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
  });
  Assert.less(
    links.length,
    MANY_LINKS,
    "query default limited to less than many"
  );
  Assert.greater(links.length, 6, "query default to more than visible count");
});

add_task(async function getTopFrencentSites_allowedProtocols() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;

  // add a visit from a file:// site
  let testURI = "file:///some/file/path.png";
  await PlacesTestUtils.addVisits(testURI);

  let links = await provider.getTopSites({
    topsiteFrecency: FRECENCY_THRESHOLD,
  });
  Assert.equal(links.length, 0, "don't get sites with the file:// protocol");

  // now add a site with an allowed protocol
  testURI = "http://www.mozilla.com";
  await PlacesTestUtils.addVisits(testURI);

  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(links.length, 1, "http:// is an allowed protocol");

  // and just to be sure, add a visit to a site with ftp:// protocol
  testURI = "ftp://bad/example";
  await PlacesTestUtils.addVisits(testURI);

  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(
    links.length,
    1,
    "we still only accept http:// and https:// for top sites"
  );

  // add a different allowed protocol
  testURI = "https://https";
  await PlacesTestUtils.addVisits(testURI);

  links = await provider.getTopSites({ topsiteFrecency: FRECENCY_THRESHOLD });
  Assert.equal(
    links.length,
    2,
    "we now accept both http:// and https:// for top sites"
  );
});

add_task(async function getTopFrecentSites_order() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamLinks;
  let { TRANSITION_TYPED } = PlacesUtils.history;

  let timeEarlier = timeDaysAgo(0);
  let timeLater = timeDaysAgo(2);

  let visits = [
    // frecency 200
    {
      uri: "https://mozilla1.com/0",
      visitDate: timeEarlier,
      transition: TRANSITION_TYPED,
    },
    // sort by url, frecency 200
    {
      uri: "https://mozilla2.com/1",
      visitDate: timeEarlier,
      transition: TRANSITION_TYPED,
    },
    // sort by last visit date, frecency 200
    {
      uri: "https://mozilla3.com/2",
      visitDate: timeLater,
      transition: TRANSITION_TYPED,
    },
    // sort by frecency, frecency 10
    { uri: "https://mozilla0.com/", visitDate: timeLater },
  ];

  let links = await provider.getTopSites({ topsiteFrecency: 0 });
  Assert.equal(links.length, 0, "empty history yields empty links");

  // map of page url to favicon url
  let faviconData = new Map();
  faviconData.set("https://mozilla3.com/2", image1x1);

  await PlacesTestUtils.addVisits(visits);
  await PlacesTestUtils.addFavicons(faviconData);

  links = await provider.getTopSites({ topsiteFrecency: 0 });
  Assert.equal(
    links.length,
    visits.length,
    "number of links added is the same as obtain by getTopFrecentSites"
  );

  // first link doesn't have a favicon
  Assert.equal(
    links[0].url,
    visits[0].uri,
    "links are obtained in the expected order"
  );
  Assert.equal(null, links[0].favicon, "favicon data is stored as expected");
  Assert.ok(
    isVisitDateOK(links[0].lastVisitDate),
    "visit date within expected range"
  );

  // second link doesn't have a favicon
  Assert.equal(
    links[1].url,
    visits[1].uri,
    "links are obtained in the expected order"
  );
  Assert.equal(null, links[1].favicon, "favicon data is stored as expected");
  Assert.ok(
    isVisitDateOK(links[1].lastVisitDate),
    "visit date within expected range"
  );

  // third link should have the favicon data that we added
  Assert.equal(
    links[2].url,
    visits[2].uri,
    "links are obtained in the expected order"
  );
  Assert.equal(
    faviconData.get(links[2].url),
    links[2].favicon,
    "favicon data is stored as expected"
  );
  Assert.ok(
    isVisitDateOK(links[2].lastVisitDate),
    "visit date within expected range"
  );

  // fourth link doesn't have a favicon
  Assert.equal(
    links[3].url,
    visits[3].uri,
    "links are obtained in the expected order"
  );
  Assert.equal(null, links[3].favicon, "favicon data is stored as expected");
  Assert.ok(
    isVisitDateOK(links[3].lastVisitDate),
    "visit date within expected range"
  );
});

add_task(async function getTopFrecentSites_hideWithSearchParam() {
  await setUpActivityStreamTest();

  let pref = "browser.newtabpage.activity-stream.hideTopSitesWithSearchParam";
  let provider = NewTabUtils.activityStreamLinks;

  // This maps URL search params to objects describing whether a URL with those
  // params is expected to be included in the returned links. Each object maps
  // from effective hide-with search params to whether the URL is expected to be
  // included.
  let tests = {
    "": {
      "": true,
      test: true,
      "test=": true,
      "test=hide": true,
      nomatch: true,
      "nomatch=": true,
      "nomatch=hide": true,
    },
    test: {
      "": true,
      test: false,
      "test=": false,
      "test=hide": true,
      nomatch: true,
      "nomatch=": true,
      "nomatch=hide": true,
    },
    "test=hide": {
      "": true,
      test: false,
      "test=": true,
      "test=hide": false,
      nomatch: true,
      "nomatch=": true,
      "nomatch=hide": true,
    },
    "test=foo&test=hide": {
      "": true,
      test: false,
      "test=": true,
      "test=hide": false,
      nomatch: true,
      "nomatch=": true,
      "nomatch=hide": true,
    },
  };

  for (let [urlParams, expected] of Object.entries(tests)) {
    for (let prefValue of Object.keys(expected)) {
      info(
        "Running test: " + JSON.stringify({ urlParams, prefValue, expected })
      );

      // Add a visit to a URL with search params `urlParams`.
      let url = new URL("http://example.com/");
      url.search = urlParams;
      await PlacesTestUtils.addVisits(url);

      // Set the pref to `prefValue`.
      Services.prefs.setCharPref(pref, prefValue);

      // Call `getTopSites()` with all the test values for `hideWithSearchParam`
      // plus undefined. When `hideWithSearchParam` is undefined, the pref value
      // should be used. Otherwise it should override the pref.
      for (let hideWithSearchParam of [undefined, ...Object.keys(expected)]) {
        info(
          "Calling getTopSites() with hideWithSearchParam: " +
            JSON.stringify(hideWithSearchParam)
        );

        let options = { topsiteFrecency: FRECENCY_THRESHOLD };
        if (hideWithSearchParam !== undefined) {
          options = { ...options, hideWithSearchParam };
        }
        let links = await provider.getTopSites(options);

        let effectiveHideWithParam =
          hideWithSearchParam === undefined ? prefValue : hideWithSearchParam;
        if (expected[effectiveHideWithParam]) {
          Assert.equal(links.length, 1, "One link returned");
          Assert.equal(links[0].url, url.toString(), "Expected link returned");
        } else {
          Assert.equal(links.length, 0, "No links returned");
        }
      }

      await PlacesUtils.history.clear();
    }
  }

  Services.prefs.clearUserPref(pref);
});

add_task(async function activityStream_blockedURLs() {
  await setUpActivityStreamTest();
  const link = { url: "https://blocked.example.com/" };
  await PlacesTestUtils.addVisits({
    uri: link.url,
    transition: PlacesUtils.history.TRANSITION_TYPED,
  });
  registerCleanupFunction(() => NewTabUtils.blockedLinks.unblock(link));

  const options = { topsiteFrecency: 0, includeFavicon: false };
  const provider = NewTabUtils.activityStreamLinks;
  const urls = async extra =>
    (await provider.getTopSites({ ...options, ...extra })).map(
      site => site.url
    );
  Assert.ok((await urls()).includes(link.url), "Visited site is available");

  const notified = TestUtils.topicObserved("newtab-linkBlocked", () =>
    NewTabUtils.blockedLinks.isBlocked(link)
  );
  provider.blockURL(link);
  await notified;
  Assert.ok(!(await urls()).includes(link.url), "Blocked site is filtered");
  Assert.ok(
    (await urls({ ignoreBlocked: true })).includes(link.url),
    "Callers can explicitly include blocked sites"
  );

  NewTabUtils.blockedLinks.unblock(link);
  Assert.ok((await urls()).includes(link.url), "Unblocked site is available");
});

add_task(async function activityStream_getTotalBookmarksCount() {
  await setUpActivityStreamTest();

  let provider = NewTabUtils.activityStreamProvider;
  let bookmarks = [
    {
      url: "https://mozilla1.com/0",
      parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    },
    {
      url: "https://mozilla1.com/1",
      parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    },
  ];

  let bookmarksSize = await provider.getTotalBookmarksCount();
  Assert.equal(
    bookmarksSize,
    0,
    ".getTotalBookmarksCount() returns 0 for an empty bookmarks table"
  );

  for (const bookmark of bookmarks) {
    await PlacesUtils.bookmarks.insert(bookmark);
  }

  bookmarksSize = await provider.getTotalBookmarksCount();
  Assert.equal(
    bookmarksSize,
    2,
    ".getTotalBookmarksCount() returns 2 after 2 bookmarks are inserted"
  );
});

const puny = "xn--kpry57d";
const idn = "台灣";

add_task(async function test_shortURL() {
  Assert.equal(
    NewTabUtils.shortURL({ url: false }),
    "",
    "Should return a blank string if url is falsey"
  );
  Assert.equal(
    NewTabUtils.shortURL({ url: "" }),
    "",
    "Should return a blank string if url is empty"
  );
  Assert.equal(
    NewTabUtils.shortURL({}),
    "",
    "Should return a blank string if url is missing"
  );

  const invalidURLs = [
    true,
    "something",
    "http:",
    "http::double",
    "http://badport:65536/",
  ];
  invalidURLs.forEach(url =>
    Assert.equal(
      NewTabUtils.shortURL({ url }),
      url,
      `Should return the invalid url as-is: ${url}`
    )
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "http://com.blah.com" }),
    "com.blah",
    "Should remove the eTLD"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: `http://${puny}.blah.com` }),
    `${idn}.blah`,
    "Should convert punycode to IDN"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "http://bar.com" }),
    "bar",
    "Should get the hostname from .url"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "http://foo.www.com" }),
    "foo.www",
    "Should not strip out www if not the first subdomain"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "HTTP://FOO.COM" }),
    "foo",
    "Should convert to lowercase"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "http://foo.com:8888" }),
    "foo",
    "Should not include the port"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "file:///foo/bar.txt" }),
    "/foo/bar.txt",
    "Should return the path for file: URLs"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "about:newtab" }),
    "newtab",
    "Should return the content for about: URLs"
  );

  Assert.equal(
    NewTabUtils.shortURL({ url: "about:" }),
    "about:",
    "Should fall back to full URL as a last resort"
  );
});

add_task(async function test_shortHostname() {
  Assert.equal(
    NewTabUtils.shortHostname(""),
    "",
    "Should return a blank string if hostname is empty"
  );

  const invalidHostnames = ["something/something", "http:", "http::double"];
  invalidHostnames.forEach(host =>
    Assert.equal(
      NewTabUtils.shortHostname(host),
      host,
      `Should return the input for invalid hostnames: ${host}`
    )
  );

  Assert.equal(
    NewTabUtils.shortHostname("com.blah.com"),
    "com.blah",
    "Should remove the eTLD"
  );

  Assert.equal(
    NewTabUtils.shortHostname("foo.com/bar"),
    "foo",
    "Should remove eTLD and path"
  );

  Assert.equal(
    NewTabUtils.shortHostname("http://foo.com/"),
    "http://foo",
    "Should remove eTLD and keep protocol"
  );

  Assert.equal(
    NewTabUtils.shortHostname(`${puny}.blah.com`),
    `${idn}.blah`,
    "Should convert punycode to IDN"
  );

  Assert.equal(
    NewTabUtils.shortHostname("foo.www.com"),
    "foo.www",
    "Should not strip out www if not the first subdomain"
  );

  Assert.equal(
    NewTabUtils.shortHostname("FOO.COM"),
    "foo",
    "Should convert to lowercase"
  );

  Assert.equal(
    NewTabUtils.shortHostname("127.0.0.1"),
    "127.0.0.1",
    "Should return hostname for IP address"
  );

  Assert.equal(
    NewTabUtils.shortHostname("www.gov.uk"),
    "gov.uk",
    "Should return the eTLD for www-only non-eTLD"
  );

  Assert.equal(
    NewTabUtils.shortHostname(`www.${puny}`),
    idn,
    "Should return IDN for www-only non-eTLD"
  );
});
