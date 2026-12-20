/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const userContextId1 = 3;
const userContextId2 = 5;
const tabGroupId = "1234567890-1";
const url = "http://foo.mozilla.org/";
const url2 = "http://foo2.mozilla.org/";

add_task(async function test_registration_counts() {
  await UrlbarOpenTabs.registerOpenTab(url, userContextId1, null, false);
  await UrlbarOpenTabs.registerOpenTab(url, userContextId1, null, false);
  await UrlbarOpenTabs.registerOpenTab(url2, userContextId1, null, false);
  await UrlbarOpenTabs.registerOpenTab(url, userContextId2, tabGroupId, false);
  Assert.deepEqual(
    [
      [url, userContextId1, null],
      [url2, userContextId1, null],
    ],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(userContextId1),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    [[url, userContextId2, tabGroupId]],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(userContextId2),
    "Found all the expected tabs"
  );
  await PlacesUtils.promiseLargeCacheDBConnection();
  await UrlbarOpenTabs.promiseDBPopulated;
  Assert.deepEqual(
    [
      { url, userContextId: userContextId1, tabGroup: null, count: 2 },
      { url, userContextId: userContextId2, tabGroup: tabGroupId, count: 1 },
      { url: url2, userContextId: userContextId1, tabGroup: null, count: 1 },
    ],
    await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests(),
    "Found all the expected tabs"
  );

  await UrlbarOpenTabs.unregisterOpenTab(url2, userContextId1, null, false);
  Assert.deepEqual(
    [[url, userContextId1, null]],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(userContextId1),
    "Found all the expected tabs"
  );
  await UrlbarOpenTabs.unregisterOpenTab(url, userContextId1, null, false);
  Assert.deepEqual(
    [[url, userContextId1, null]],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(userContextId1),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    [
      { url, userContextId: userContextId1, tabGroup: null, count: 1 },
      { url, userContextId: userContextId2, tabGroup: tabGroupId, count: 1 },
    ],
    await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests(),
    "Found all the expected tabs"
  );

  // Make sure memory DB handles registerOpenTab correctly.
  await UrlbarOpenTabs.registerOpenTab(url, userContextId1, null, false);
  Assert.deepEqual(
    [
      { url, userContextId: userContextId1, tabGroup: null, count: 2 },
      { url, userContextId: userContextId2, tabGroup: tabGroupId, count: 1 },
    ],
    await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests(),
    "No duplicate records found"
  );
  await UrlbarOpenTabs.unregisterOpenTab(url, userContextId1, null, false);
  Assert.deepEqual(
    [
      { url, userContextId: userContextId1, tabGroup: null, count: 1 },
      { url, userContextId: userContextId2, tabGroup: tabGroupId, count: 1 },
    ],
    await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests(),
    "Record was kept until count reaches zero"
  );

  await UrlbarOpenTabs.unregisterOpenTab(url, userContextId1, null, false);
  await UrlbarOpenTabs.unregisterOpenTab(
    url,
    userContextId2,
    tabGroupId,
    false
  );
  Assert.deepEqual(
    [],
    await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests(),
    "Records were cleaned up"
  );
});

add_task(async function test_openTabs_mixedtype_input() {
  // Passing the userContextId as a string, rather than a number, is a fairly
  // common mistake, check the API handles both properly.
  Assert.deepEqual(
    [],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(1),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    [],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(2),
    "Found all the expected tabs"
  );
  await UrlbarOpenTabs.registerOpenTab(url, 1, null, false);
  await UrlbarOpenTabs.registerOpenTab(url, "2", null, false);
  Assert.deepEqual(
    [[url, 1, null]],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(1),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    [[url, 2, null]],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(2),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(1),
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId("1"),
    "Also check getOpenTabs adapts to the argument type"
  );
  await UrlbarOpenTabs.unregisterOpenTab(url, "1", null, false);
  await UrlbarOpenTabs.unregisterOpenTab(url, 2, null, false);
  Assert.deepEqual(
    [],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(1),
    "Found all the expected tabs"
  );
  Assert.deepEqual(
    [],
    UrlbarOpenTabs.getOpenTabUrlsForUserContextId(2),
    "Found all the expected tabs"
  );
});

add_task(async function test_private_windows() {
  Assert.equal(
    0,
    UrlbarOpenTabs.getOpenTabUrls().size,
    "Check there's no open tabs"
  );
  Assert.equal(
    0,
    UrlbarOpenTabs.getOpenTabUrls(true).size,
    "Check there's no private open tabs"
  );
  await UrlbarOpenTabs.registerOpenTab(url, userContextId1, null, false);
  await UrlbarOpenTabs.registerOpenTab(url, userContextId2, tabGroupId, false);
  await UrlbarOpenTabs.registerOpenTab(url2, 0, null, true);
  Assert.equal(1, UrlbarOpenTabs.getOpenTabUrls().size, "Check open tabs");
  Assert.deepEqual(
    [
      [userContextId1, null],
      [userContextId2, tabGroupId],
    ],
    Array.from(UrlbarOpenTabs.getOpenTabUrls().get(url)),
    "Check the tab is in 2 userContextIds"
  );
  Assert.equal(
    1,
    UrlbarOpenTabs.getOpenTabUrls(true).size,
    "Check open private tabs"
  );
  Assert.deepEqual(
    [[-1, null]],
    Array.from(UrlbarOpenTabs.getOpenTabUrls(true).get(url2)),
    "Check the tab is in the private userContextId"
  );
  await UrlbarOpenTabs.unregisterOpenTab(url, userContextId1, null, false);
  await UrlbarOpenTabs.unregisterOpenTab(
    url,
    userContextId2,
    tabGroupId,
    false
  );
  await UrlbarOpenTabs.unregisterOpenTab(url2, 0, null, true);
});

add_task(async function test_openTabsInGroup() {
  Assert.equal(
    0,
    UrlbarOpenTabs.getOpenTabUrls().size,
    "Check there's no open tabs"
  );

  await UrlbarOpenTabs.registerOpenTab(url2, 0, tabGroupId, false);
  let expected = {
    count: 1,
    tabGroup: tabGroupId,
    url: url2,
    userContextId: 0,
  };
  let result = await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests();
  Assert.deepEqual(result, [expected], "Open tab is registered with group");

  await UrlbarOpenTabs.unregisterOpenTab(url2, 0, null, false);
  result = await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests();
  Assert.deepEqual(
    result,
    [expected],
    "Open tab is still registered even when unregistering same URL/contextid not in group"
  );

  await UrlbarOpenTabs.unregisterOpenTab(url2, 0, tabGroupId, false);
  result = await UrlbarOpenTabs.getDatabaseRegisteredOpenTabsForTests();
  Assert.deepEqual(result, [], "Open tab is unregistered");
});
