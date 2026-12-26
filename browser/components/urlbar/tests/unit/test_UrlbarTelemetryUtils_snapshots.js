/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { UrlbarTelemetryUtils } = ChromeUtils.importESModule(
  "chrome://browser/content/urlbar/UrlbarTelemetryUtils.mjs"
);

function makeResult(url) {
  return new UrlbarResult({
    type: UrlbarShared.RESULT_TYPE.URL,
    source: UrlbarShared.RESULT_SOURCE.HISTORY,
    payload: { url, title: "Title for " + url },
  });
}

add_task(function test_exposure_helpers() {
  let result = makeResult("https://example.com/exposed");
  let visible = [result, makeResult("https://example.com/other")];
  let { resultType } = UrlbarTelemetryUtils.exposureEntry(result, {
    isPrivate: false,
  });
  Assert.equal(typeof resultType, "string", "exposureEntry returns a type");
  Assert.ok(
    UrlbarTelemetryUtils.exposureTerminal(result, null, visible),
    "a visible result is terminal"
  );
  Assert.ok(
    !UrlbarTelemetryUtils.exposureTerminal(
      makeResult("https://example.com/gone"),
      null,
      visible
    ),
    "a result no longer visible is not terminal"
  );
});

add_task(function test_collectBounceSnapshot() {
  let result = makeResult("https://example.com/picked");
  result.rowIndex = 1;
  let visibleResults = [result, makeResult("https://example.com/other")];
  let snapshot = UrlbarTelemetryUtils.collectBounceSnapshot(
    { type: "keydown" },
    {
      result,
      searchString: "foo",
      selType: "history",
      searchSource: "urlbar",
      windowMode: "classic",
    },
    { timeStamp: 0, interactionType: "typed", searchString: "foo" },
    visibleResults
  );
  // Resolve the action at pick time without retaining the DOM event.
  Assert.equal(snapshot.action, "enter", "action resolved from the event");
  Assert.ok(!("event" in snapshot), "the DOM event is not stored");
  Assert.equal(snapshot.numChars, "3", "numChars");
  Assert.equal(snapshot.selIndex, 1, "selIndex from the picked result");
  Assert.equal(
    snapshot.visibleResults,
    visibleResults,
    "visible results captured next to selIndex"
  );
  Assert.equal(snapshot.searchSource, "urlbar", "searchSource");
  Assert.equal(
    UrlbarTelemetryUtils.collectBounceSnapshot(null, {}, null),
    null,
    "no snapshot without a session"
  );
});
