/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

const { PlacesQuery } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesQuery.sys.mjs"
);

const placesQuery = new PlacesQuery();

registerCleanupFunction(() => placesQuery.close());

async function waitForUpdateHistoryTask(updateTask) {
  const promise = new Promise(resolve =>
    placesQuery.observeHistory(newHistory => resolve(newHistory))
  );
  await updateTask();
  return promise;
}

add_task(async function test_visits_cache_is_updated() {
  const now = new Date();
  info("Insert the first visit.");
  await PlacesUtils.history.insert({
    url: "https://www.example.com/",
    title: "Example Domain",
    visits: [{ date: now }],
  });
  let history = await placesQuery.getHistory();
  const mapKey = placesQuery.getStartOfDayTimestamp(now);
  history = history.get(mapKey);
  Assert.equal(history.length, 1);
  Assert.equal(history[0].url, "https://www.example.com/");
  Assert.equal(history[0].date.getTime(), now.getTime());
  Assert.equal(history[0].title, "Example Domain");

  info("Insert the next visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://example.net/",
      visits: [{ date: now }],
    })
  );
  history = history.get(mapKey);
  Assert.equal(history.length, 2);
  Assert.equal(
    history[0].url,
    "https://example.net/",
    "The most recent visit should come first."
  );
  Assert.equal(history[0].date.getTime(), now.getTime());

  info("Remove the first visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.remove("https://www.example.com/")
  );
  history = history.get(mapKey);
  Assert.equal(history.length, 1);
  Assert.equal(history[0].url, "https://example.net/");

  info("Remove all visits.");
  history = await waitForUpdateHistoryTask(() => PlacesUtils.history.clear());
  Assert.equal(history.size, 0);
});

add_task(async function test_filter_visits_by_age() {
  const now = new Date();
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      visits: [{ date: new Date("2000-01-01T12:00:00") }],
    },
    {
      url: "https://example.net/",
      visits: [{ date: now }],
    },
  ]);
  let history = await placesQuery.getHistory({ daysOld: 1 });
  Assert.equal(history.size, 1, "The older visit should be excluded.");
  Assert.equal(
    history.get(placesQuery.getStartOfDayTimestamp(now))[0].url,
    "https://example.net/"
  );
  await PlacesUtils.history.clear();
});

add_task(async function test_visits_sort_option() {
  const now = new Date();
  info("Get history sorted by site.");
  await PlacesUtils.history.insertMany([
    { url: "https://www.reddit.com/", visits: [{ date: now }] },
    { url: "https://twitter.com/", visits: [{ date: now }] },
  ]);
  let history = await placesQuery.getHistory({ sortBy: "site" });
  ["reddit.com", "twitter.com"].forEach(domain =>
    Assert.ok(history.has(domain))
  );

  info("Insert the next visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.wikipedia.org/",
      visits: [{ date: now }],
    })
  );
  ["reddit.com", "twitter.com", "wikipedia.org"].forEach(domain =>
    Assert.ok(history.has(domain))
  );

  info("Update the sort order.");
  history = await placesQuery.getHistory({ sortBy: "date" });
  const mapKey = placesQuery.getStartOfDayTimestamp(now);
  Assert.equal(history.get(mapKey).length, 3);

  info("Insert the next visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.youtube.com/",
      visits: [{ date: now }],
    })
  );
  Assert.equal(history.get(mapKey).length, 4);
  await PlacesUtils.history.clear();
});

add_task(async function test_visits_limit_option() {
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      visits: [{ date: new Date() }],
    },
    {
      url: "https://example.net/",
      visits: [{ date: new Date() }],
    },
  ]);
  let history = await placesQuery.getHistory({ limit: 1 });
  Assert.equal(
    [...history.values()].reduce((acc, { length }) => acc + length, 0),
    1,
    "Number of visits should be limited to 1."
  );
  await PlacesUtils.history.clear();
});

add_task(async function test_dedupe_visits_by_url() {
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      visits: [{ date: yesterday }],
    },
    {
      url: "https://www.example.com/",
      visits: [{ date: today }],
    },
    {
      url: "https://www.example.com/",
      visits: [{ date: today }],
    },
  ]);
  info("Get history sorted by date.");
  let history = await placesQuery.getHistory({ sortBy: "date" });
  Assert.equal(
    history.get(placesQuery.getStartOfDayTimestamp(yesterday)).length,
    1,
    "There was only one visit from yesterday."
  );
  Assert.equal(
    history.get(placesQuery.getStartOfDayTimestamp(today)).length,
    1,
    "The duplicate visit from today should be removed."
  );
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.example.com/",
      visits: [{ date: today }],
    })
  );
  Assert.equal(
    history.get(placesQuery.getStartOfDayTimestamp(today)).length,
    1,
    "Visits inserted from `page-visited` events should be deduped."
  );

  info("Get history sorted by site.");
  history = await placesQuery.getHistory({ sortBy: "site" });
  Assert.equal(
    history.get("example.com").length,
    1,
    "The duplicate visits for this site should be removed."
  );
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.example.com/",
      visits: [{ date: yesterday }],
    })
  );
  const visits = history.get("example.com");
  Assert.equal(
    visits.length,
    1,
    "Visits inserted from `page-visited` events should be deduped."
  );
  Assert.equal(
    visits[0].date.getTime(),
    today.getTime(),
    "Deduping keeps the most recent visit."
  );

  await PlacesUtils.history.clear();
});

add_task(async function test_search_visits() {
  const now = new Date();
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      title: "First Visit",
      visits: [{ date: now }],
    },
    {
      url: "https://example.net/",
      title: "Second Visit",
      visits: [{ date: now }],
    },
  ]);

  let results = await placesQuery.searchHistory("Visit");
  Assert.equal(results.length, 2, "Both visits match the search query.");

  results = await placesQuery.searchHistory("First Visit");
  Assert.equal(results.length, 1, "One visit matches the search query.");

  results = await placesQuery.searchHistory("Bogus");
  Assert.equal(results.length, 0, "Neither visit matches the search query.");

  await PlacesUtils.history.clear();
});

add_task(async function test_search_cancellation_is_scoped_to_the_query() {
  const first = new PlacesQuery();
  const other = new PlacesQuery();
  first.initializeCache({ sortBy: "date" });
  other.initializeCache({ sortBy: "date" });
  const pending = new Map();
  const database = {
    executeCached(sql, { query }, onRow) {
      const { promise, resolve } = Promise.withResolvers();
      pending.set(query, { resolve, onRow });
      return promise;
    },
  };
  const stub = sinon
    .stub(PlacesUtils, "promiseLargeCacheDBConnection")
    .resolves(database);
  try {
    const slow = first.searchHistory("slow");
    const independent = other.searchHistory("independent");
    await TestUtils.waitForCondition(() => pending.size === 2);
    const latest = first.searchHistory("latest");
    await TestUtils.waitForCondition(() => pending.has("latest"));

    const cancel = sinon.spy();
    pending.get("slow").onRow({}, cancel);
    pending.get("slow").resolve();
    await Assert.rejects(slow, /AbortError/);
    Assert.ok(cancel.calledOnce, "Only the superseded statement is cancelled");

    first.close();
    pending.get("latest").resolve();
    await Assert.rejects(latest, /AbortError/);
    pending.get("independent").resolve();
    Assert.deepEqual(
      await independent,
      [],
      "Closing one query leaves the other search intact"
    );
  } finally {
    stub.restore();
    first.close();
    other.close();
  }
});

add_task(async function test_sort_by_date_and_site() {
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );
  await PlacesUtils.history.insertMany([
    {
      url: "https://en.wikipedia.org/wiki/Mozilla",
      visits: [{ date: yesterday }],
    },
    {
      url: "https://en.wikipedia.org/wiki/Mozilla",
      visits: [{ date: today }],
    },
    {
      url: "https://en.wikipedia.org/wiki/Firefox",
      visits: [{ date: today }],
    },
    {
      url: "https://www.example.com/",
      visits: [{ date: today }],
    },
  ]);

  let history = await placesQuery.getHistory({ sortBy: "datesite" });
  const sitesFromYesterday = history.get(
    placesQuery.getStartOfDayTimestamp(yesterday)
  );
  Assert.equal(sitesFromYesterday.size, 1, "One site was visited yesterday.");
  Assert.equal(
    sitesFromYesterday.get("en.wikipedia.org").length,
    1,
    "One visit was made to en.wikipedia.org."
  );

  let sitesFromToday = history.get(placesQuery.getStartOfDayTimestamp(today));
  Assert.equal(sitesFromToday.size, 2, "Two sites were visited today.");
  Assert.equal(
    sitesFromToday.get("en.wikipedia.org").length,
    2,
    "Two visits were made to en.wikipedia.org."
  );
  Assert.equal(
    sitesFromToday.get("example.com").length,
    1,
    "One visit was made to example.com."
  );

  info("Insert the next visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://example.net/",
      visits: [{ date: today }],
    })
  );
  sitesFromToday = history.get(placesQuery.getStartOfDayTimestamp(today));
  Assert.equal(sitesFromToday.size, 3, "Three sites were visited today.");
  Assert.equal(
    sitesFromToday.get("example.net").length,
    1,
    "One visit was made to example.net."
  );

  await PlacesUtils.history.clear();
});

add_task(async function test_sort_by_last_visited() {
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );

  info("Insert multiple visits to the same URL.");
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      visits: [{ date: yesterday }],
    },
    {
      url: "https://www.example.com/",
      visits: [{ date: today }],
    },
  ]);

  let history = await placesQuery.getHistory({ sortBy: "lastvisited" });
  Assert.equal(history.length, 1, "Visits to the same URL are deduped.");

  info("Insert a more recent visit.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.reddit.com/",
      visits: [{ date: new Date() }],
    })
  );
  Assert.deepEqual(
    history.map(({ url }) => url),
    ["https://www.reddit.com/", "https://www.example.com/"],
    "History is sorted by recency."
  );

  await PlacesUtils.history.clear();
});

add_task(async function test_sort_by_most_visited() {
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );
  const twoDaysAgo = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 2
  );
  const lastYear = new Date(
    today.getFullYear() - 1,
    today.getMonth(),
    today.getDate()
  );
  const lastYearPlusOneDay = new Date(
    today.getFullYear() - 1,
    today.getMonth(),
    today.getDate() + 1
  );

  info("Insert pages with different visit counts.");
  await PlacesUtils.history.insertMany([
    {
      url: "https://www.example.com/",
      title: "Most Visited Example",
      visits: [
        { date: lastYear },
        { date: lastYearPlusOneDay },
        { date: today },
      ],
    },
    {
      url: "https://www.reddit.com/",
      title: "Most Visited Reddit",
      visits: [{ date: twoDaysAgo }],
    },
    {
      url: "https://www.wikipedia.org/",
      title: "Most Visited Wikipedia",
      visits: [{ date: yesterday }],
    },
  ]);

  let history = await placesQuery.getHistory({ sortBy: "mostvisited" });
  Assert.deepEqual(
    history.map(({ url, visitCount }) => [url, visitCount]),
    [
      ["https://www.example.com/", 3],
      ["https://www.wikipedia.org/", 1],
      ["https://www.reddit.com/", 1],
    ],
    "History is sorted by all-time visit count, with ties sorted by recency."
  );

  info("Visit a page again.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.reddit.com/",
      visits: [{ date: new Date() }],
    })
  );
  Assert.deepEqual(
    history.map(({ url, visitCount }) => [url, visitCount]),
    [
      ["https://www.example.com/", 3],
      ["https://www.reddit.com/", 2],
      ["https://www.wikipedia.org/", 1],
    ],
    "A page visited again moves to its new position and is deduped."
  );

  info("Visit a new page.");
  history = await waitForUpdateHistoryTask(() =>
    PlacesUtils.history.insert({
      url: "https://www.youtube.com/",
      visits: [{ date: new Date() }],
    })
  );
  Assert.deepEqual(
    history.map(({ url }) => url),
    [
      "https://www.example.com/",
      "https://www.reddit.com/",
      "https://www.youtube.com/",
      "https://www.wikipedia.org/",
    ],
    "A new page is placed above older pages with the same visit count."
  );

  const results = await placesQuery.searchHistory("Most Visited");
  Assert.deepEqual(
    results.map(({ url, visitCount }) => [url, visitCount]),
    [
      ["https://www.example.com/", 3],
      ["https://www.reddit.com/", 2],
      ["https://www.wikipedia.org/", 1],
    ],
    "Search results are sorted by all-time visit count."
  );

  await PlacesUtils.history.clear();
});

add_task(async function test_page_title_changed() {
  let now = new Date();
  await PlacesUtils.history.insert({
    url: "https://www.example.com/",
    title: "Old Title",
    visits: [{ date: now }],
  });

  let history = await placesQuery.getHistory();
  let mapKey = placesQuery.getStartOfDayTimestamp(now);
  Assert.equal(
    history.get(mapKey)[0].title,
    "Old Title",
    "Initial title is correct."
  );

  info("Update page title.");
  placesQuery.handlePageTitleChanged({
    url: "https://www.example.com/",
    title: "New Title",
  });
  Assert.equal(history.get(mapKey)[0].title, "New Title", "Title is updated.");

  await PlacesUtils.history.clear();
});

add_task(async function test_site_groups_keep_protocols_separate() {
  await PlacesUtils.history.clear();
  const urls = [
    "file:///tmp/places-query-group.html",
    "ftp://example.net/places-query-group",
    "https://example.com/places-query-group",
  ];
  const query = new PlacesQuery();
  try {
    await PlacesUtils.history.insertMany(
      urls.map(url => ({ url, visits: [{ date: new Date() }] }))
    );
    const history = await query.getHistory({ sortBy: "site" });
    Assert.deepEqual(
      history.get("").map(item => item.url),
      [urls[0]],
      "The local files group contains only local files"
    );
    Assert.equal(
      history.size,
      urls.length,
      "Other protocols keep their own site group"
    );
    Assert.deepEqual(
      [...history.values()]
        .flatMap(items => items.map(item => item.url))
        .sort(),
      [...urls].sort(),
      "Grouping retains every page"
    );
  } finally {
    query.close();
    await PlacesUtils.history.clear();
  }
});

async function withPausedHistoryQuery(callback) {
  placesQuery.close();
  await PlacesUtils.history.clear();
  const url = "https://example.com/history-query-ownership";
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  await PlacesUtils.history.insert({
    url,
    visits: [{ date: yesterday }, { date: today }],
  });
  const db = await PlacesUtils.promiseDBConnection();
  let resume, started;
  const paused = new Promise(resolve => {
    resume = resolve;
  });
  const ready = new Promise(resolve => {
    started = resolve;
  });
  let calls = 0;
  const connection = sinon.stub(PlacesUtils, "promiseDBConnection").resolves({
    async executeCached(...args) {
      const rows = await db.executeCached(...args);
      if (++calls === 1) {
        started();
        await paused;
      }
      return rows;
    },
  });
  const query = new PlacesQuery();
  try {
    await callback({ query, ready, resume, url, calls: () => calls });
  } finally {
    resume();
    query.close();
    connection.restore();
    await PlacesUtils.history.clear();
  }
}

add_task(async function test_concurrent_history_queries_keep_cache_ownership() {
  await withPausedHistoryQuery(async ({ query, ready, resume, url }) => {
    const dated = query.getHistory({ sortBy: "date" });
    await ready;
    const flat = await query.getHistory({ sortBy: "lastvisited" });
    resume();
    Assert.equal(
      await dated,
      null,
      "The replaced query does not expose a different cache shape"
    );
    Assert.equal(
      flat.length,
      1,
      "The page appears once in the replacement list"
    );
    Assert.equal(flat[0].url, url);
    Assert.equal(
      query.cachedHistory,
      flat,
      "Old day rows do not contaminate the flat cache"
    );
  });
});

add_task(async function test_concurrent_matching_history_queries_share_fetch() {
  await withPausedHistoryQuery(async ({ query, ready, resume, url, calls }) => {
    const first = query.getHistory({ sortBy: "lastvisited" });
    await ready;
    let settled = false;
    const second = query.getHistory({ sortBy: "lastvisited" }).then(result => {
      settled = true;
      return result;
    });
    await TestUtils.waitForTick();
    Assert.ok(
      !settled,
      "A second caller waits for the pending database result"
    );
    resume();
    const [one, two] = await Promise.all([first, second]);
    Assert.equal(one, two, "Both callers receive the completed cache");
    Assert.equal(two[0].url, url);
    Assert.equal(calls(), 1, "The query runs only once");
  });
});

add_task(async function test_history_query_close_during_fetch() {
  await withPausedHistoryQuery(async ({ query, ready, resume }) => {
    const pending = query.getHistory();
    await ready;
    query.close();
    resume();
    Assert.equal(
      await pending,
      null,
      "A closed owner does not publish a pending result"
    );
    Assert.equal(query.cachedHistory, null, "The cache remains released");
    const reopened = await query.getHistory({ sortBy: "lastvisited" });
    Assert.equal(reopened.length, 1, "A new owner can reopen the query");
  });
});

add_task(async function test_optional_history_tags_follow_bookmark_changes() {
  await PlacesUtils.history.clear();
  const url = "https://example.com/history-tag-query-fixture";
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url,
    title: "History tag query fixture",
  });
  const taggedQuery = new PlacesQuery({ includeTags: true });
  const plainQuery = new PlacesQuery();
  const tags = ["history-tag-one", "history-tag-two"];
  try {
    PlacesUtils.tagging.tagURI(Services.io.newURI(url), [tags[0]]);
    await PlacesUtils.history.insert({ url, visits: [{ date: new Date() }] });
    const options = { sortBy: "lastvisited", daysOld: Infinity };
    const plain = await plainQuery.getHistory(options);
    const tagged = await taggedQuery.getHistory(options);
    Assert.ok(
      !Object.hasOwn(plain[0], "tags"),
      "Other query owners keep their existing shape"
    );
    Assert.equal(
      tagged[0].tags,
      tags[0],
      "The history manager can request bookmark tags"
    );
    const nextTags = new Promise(resolve =>
      taggedQuery.observeHistory(rows => {
        if (rows[0]?.tags === tags.join(",")) {
          resolve(rows);
        }
      })
    );
    PlacesUtils.tagging.tagURI(Services.io.newURI(url), [tags[1]]);
    Assert.equal(
      (await nextTags)[0].tags,
      tags.join(","),
      "Tag changes refresh the opted-in snapshot"
    );
    const nextVisit = new Promise(resolve =>
      taggedQuery.observeHistory(rows => {
        if (rows[0]?.visitCount === 2) {
          resolve(rows);
        }
      })
    );
    await PlacesUtils.history.insert({ url, visits: [{ date: new Date() }] });
    Assert.equal(
      (await nextVisit)[0].tags,
      tags.join(","),
      "New visits retain the current tags"
    );
    const search = await taggedQuery.searchHistory(tags[1], -1);
    Assert.equal(
      search[0].tags,
      tags.join(","),
      "Tag text can find a history page through the opted-in query"
    );
  } finally {
    taggedQuery.close();
    plainQuery.close();
    PlacesUtils.tagging.untagURI(Services.io.newURI(url), tags);
    await PlacesUtils.bookmarks.remove(bookmark.guid);
    await PlacesUtils.history.remove(url);
  }
});
