/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

testEngine_setup();

add_task(async function test_deduplication_for_switch_tab() {
  // Set up Places to think the tab is open locally.
  let uri = Services.io.newURI("http://example.com/");

  await PlacesTestUtils.addVisits({ uri, title: "An Example" });
  await addOpenPages(uri, 1);
  await UrlbarUtils.addToInputHistory("http://example.com/", "An");

  let query = "An";
  let context = createContext(query, { isPrivate: false });
  await check_results({
    context,
    matches: [
      makeSearchResult(context, {
        engineName: SUGGESTIONS_ENGINE_NAME,
        heuristic: true,
      }),
      makeTabSwitchResult(context, {
        uri: "http://example.com/",
        title: "An Example",
      }),
    ],
  });

  await removeOpenPages(uri, 1);
  await cleanupPlaces();
});

add_task(function test_muxer_keeps_distinct_containers_and_deduplicates_tabs() {
  const { UrlbarMuxerStandard } = ChromeUtils.importESModule(
    "moz-src:///browser/components/urlbar/UrlbarMuxerStandard.sys.mjs"
  );
  const uri = "https://example.com/container-deduplication";
  for (const reverse of [false, true]) {
    const context = createContext("container", { isPrivate: false });
    const results = [
      makeVisitResult(context, {
        uri,
        title: "Container page",
        source: UrlbarShared.RESULT_SOURCE.HISTORY,
      }),
      ...[0, 0, 1, 1, 2].map(userContextId =>
        makeTabSwitchResult(context, {
          uri,
          title: "Container page",
          userContextId,
        })
      ),
    ];
    if (reverse) {
      results.reverse();
    }
    UrlbarMuxerStandard.sort(context, results);
    Assert.equal(
      context.results.length,
      3,
      "Only one open tab per container remains"
    );
    Assert.ok(
      context.results.every(
        result => result.type == UrlbarShared.RESULT_TYPE.TAB_SWITCH
      ),
      "The open tabs replace their duplicate history result in either provider order"
    );
    Assert.deepEqual(
      context.results.map(result => result.payload.userContext.id).sort(),
      [0, 1, 2],
      "Identical URLs in distinct containers remain separate results"
    );
  }
});
