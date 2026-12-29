/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

// Test for result explanations in the urlbar view ("Last visited {date}",
// "Bookmarked {date}").

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  NewTabUtils: "resource://gre/modules/NewTabUtils.sys.mjs",
});

const SEARCH_STRING = "explanation-strings";
const BASE_URL = "https://example.com/" + SEARCH_STRING;
const URL_VISITED = BASE_URL + "-visited";
const URL_BOOKMARKED = BASE_URL + "-bookmarked";
const URL_BOOKMARKED_AND_VISITED = BASE_URL + "-bookmarked-and-visited";

const VISIT_DATE = new Date("May 11, 2013 04:00:00 PDT");
const BOOKMARK_DATE = new Date("May 11, 2014 4:00:00 PDT");

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.resultExplanations.featureGate", true]],
  });

  await PlacesTestUtils.addVisits([
    { url: URL_VISITED, visitDate: VISIT_DATE },
    { url: URL_BOOKMARKED_AND_VISITED, visitDate: VISIT_DATE },
  ]);
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: URL_BOOKMARKED,
    title: SEARCH_STRING + " bookmarked",
    dateAdded: BOOKMARK_DATE,
  });
  await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url: URL_BOOKMARKED_AND_VISITED,
    title: SEARCH_STRING + " bookmarked and visited",
    dateAdded: BOOKMARK_DATE,
  });

  registerCleanupFunction(async () => {
    await PlacesUtils.bookmarks.eraseEverything();
    await PlacesUtils.history.clear();
  });
});

// The explanation string should be shown on hover.
add_task(async function hover() {
  hoverInput();

  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: SEARCH_STRING,
  });

  const { row } = (await getDetailsByUrl(URL_VISITED)).element;
  assertExplanationVisibility(row, false);

  // Hover over the visited row.
  EventUtils.synthesizeMouseAtCenter(row, { type: "mouseover" }, window);

  assertExplanationVisibility(row, true);

  // Hover over something other than the visited row.
  EventUtils.synthesizeMouseAtCenter(gURLBar, { type: "mouseover" }, window);

  assertExplanationVisibility(row, false);

  await UrlbarTestUtils.promisePopupClose(window);
});

// The explanation string should be shown on keyboard selection.
add_task(async function selection() {
  hoverInput();

  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: SEARCH_STRING,
  });

  const { row } = (await getDetailsByUrl(URL_VISITED)).element;
  assertExplanationVisibility(row, false);

  // Select the row.
  await selectRow(row);
  Assert.equal(
    UrlbarTestUtils.getSelectedRow(window),
    row,
    "The row should be selected"
  );

  assertExplanationVisibility(row, true);

  // Move the selection to deselect the row.
  EventUtils.synthesizeKey("KEY_ArrowDown");
  Assert.notEqual(
    UrlbarTestUtils.getSelectedRow(window),
    row,
    "The row should not be selected"
  );

  assertExplanationVisibility(row, false);

  await UrlbarTestUtils.promisePopupClose(window);
});

add_task(async function explanationDates() {
  hoverInput();
  await UrlbarTestUtils.promiseAutocompleteResultPopup({
    window,
    value: SEARCH_STRING,
  });

  for (const url of [URL_VISITED, URL_BOOKMARKED, URL_BOOKMARKED_AND_VISITED]) {
    const { result, element } = await getDetailsByUrl(url);
    const { lastVisit, bookmarkDateMs } = result.payload;
    Assert.equal(
      lastVisit ?? null,
      url == URL_BOOKMARKED ? null : VISIT_DATE.getTime(),
      `Visit time for ${url}`
    );
    Assert.equal(
      bookmarkDateMs ?? null,
      url == URL_VISITED ? null : BOOKMARK_DATE.getTime(),
      `Bookmark creation time for ${url}`
    );
    EventUtils.synthesizeMouseAtCenter(
      element.row,
      { type: "mouseover" },
      window
    );
    assertExplanationVisibility(element.row, true);
  }

  await UrlbarTestUtils.promisePopupClose(window);
});

async function selectRow(row) {
  // Arrow down until the given row is selected.
  let count = UrlbarTestUtils.getResultCount(window);
  for (let i = 0; i <= count; i++) {
    if (UrlbarTestUtils.getSelectedRow(window) == row) {
      return;
    }
    EventUtils.synthesizeKey("KEY_ArrowDown");
  }
  Assert.equal(
    UrlbarTestUtils.getSelectedRow(window),
    row,
    "The row should be selectable"
  );
}

function assertExplanationVisibility(row, visible) {
  Assert.ok(
    row.hasAttribute("has-explanation"),
    "The result has an explanation"
  );
  Assert.equal(
    BrowserTestUtils.isVisible(row.querySelector(".urlbarView-explanation")),
    visible,
    "The explanation follows row selection and hover"
  );
}

async function getDetailsByUrl(url) {
  let count = UrlbarTestUtils.getResultCount(window);
  for (let i = 0; i < count; i++) {
    let details = await UrlbarTestUtils.getDetailsOfResultAt(window, i);
    if (details.url == url) {
      return details;
    }
  }
  throw new Error(`No result for ${url}`);
}

add_task(async function topSitesBookmarked() {
  const url = "https://example.com/explanation-topsite-bookmarked/";
  let bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url,
    title: "topsite bookmarked",
    dateAdded: BOOKMARK_DATE,
  });

  await SpecialPowers.pushPrefEnv({
    set: [["browser.urlbar.suggest.topsites", true]],
  });

  let info = { url };
  NewTabUtils.pinnedLinks.pin(info, 0);
  await updateTopSites(sites => sites && sites[0] && sites[0].isPinned);

  await doBookmarkTest({
    url,
    value: "",
    providerName: "UrlbarProviderTopSites",
  });

  NewTabUtils.pinnedLinks.unpin(info);
  await updateTopSites(sites => !(sites && sites[0] && sites[0].isPinned));
  await PlacesUtils.bookmarks.remove(bookmark);
  await SpecialPowers.popPrefEnv();
});

add_task(async function inputHistoryBookmarked() {
  const url = BASE_URL + "-ih-bookmarked";
  let bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url,
    title: SEARCH_STRING + " ih bookmarked",
    dateAdded: BOOKMARK_DATE,
  });
  await UrlbarUtils.addToInputHistory(url, SEARCH_STRING);

  await doBookmarkTest({
    url,
    value: SEARCH_STRING,
    providerName: "UrlbarProviderInputHistory",
  });

  await PlacesUtils.bookmarks.remove(bookmark);
  await PlacesUtils.history.remove(url);
});

add_task(async function bookmarkKeyword() {
  const url = "https://example.com/explanation-keyword-bookmark/?q=%s";
  const keyword = "test-keyword";
  let bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.unfiledGuid,
    url,
    title: "test bookmark",
    dateAdded: BOOKMARK_DATE,
  });
  await PlacesUtils.keywords.insert({ keyword, url });

  await doBookmarkTest({
    url: "https://example.com/explanation-keyword-bookmark/?q=query",
    value: `${keyword} query`,
    providerName: "UrlbarProviderBookmarkKeywords",
  });

  await PlacesUtils.keywords.remove(keyword);
  await PlacesUtils.bookmarks.remove(bookmark);
});

async function doBookmarkTest({ url, value, providerName }) {
  hoverInput();

  await UrlbarTestUtils.promiseAutocompleteResultPopup({ window, value });

  let details = await getDetailsByUrl(url);
  Assert.equal(
    details.result.providerName,
    providerName,
    `The result should come from ${providerName}.`
  );
  Assert.equal(
    details.result.payload.bookmarkDateMs,
    BOOKMARK_DATE.getTime(),
    "The result should carry the bookmark's dateAdded."
  );

  let row = details.element.row;
  EventUtils.synthesizeMouseAtCenter(row, { type: "mouseover" }, window);
  assertExplanationVisibility(row, true);

  await UrlbarTestUtils.promisePopupClose(window);
}

/**
 * Hovers the urlbar input. Each task calls this before opening the view so that
 * a pointer left over a row by an earlier task doesn't make an explanation
 * visible before we expect it.
 */
function hoverInput() {
  EventUtils.synthesizeMouseAtCenter(
    gURLBar.inputField,
    { type: "mouseover" },
    window
  );
}
