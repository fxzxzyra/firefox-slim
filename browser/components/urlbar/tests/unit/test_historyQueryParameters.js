/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function history_query_parameters() {
  UrlbarPrefs.set("suggest.searches", false);
  UrlbarPrefs.set("suggest.quickactions", false);

  const engine = await SearchService.getDefault();
  for (const params of [
    "",
    "test",
    "test=",
    "test=hide",
    "test=foo&test=hide",
    "mfadid=adm",
  ]) {
    const url = new URL("http://example.com/");
    url.search = params;
    await PlacesTestUtils.addVisits(url);
    const context = createContext("ample", { isPrivate: false });
    await check_results({
      context,
      matches: [
        makeSearchResult(context, {
          heuristic: true,
          engineName: engine.name,
          engineIconUri: await engine.getIconURL(),
        }),
        makeVisitResult(context, {
          uri: url.toString(),
          title: "test visit for " + url,
        }),
      ],
    });
    await PlacesUtils.history.clear();
  }
});
