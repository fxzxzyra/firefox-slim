/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

const { LinksCache } = ChromeUtils.importESModule(
  "resource:///modules/LinksCache.sys.mjs"
);

add_task(async function test_retry_after_failure() {
  let requests = 0;
  const links = [{ url: "https://example.com/" }];
  const cache = new LinksCache(async () => {
    if (++requests === 1) {
      throw new Error("History unavailable");
    }
    return links;
  });

  async function expectFailure() {
    await Assert.rejects(cache.request(), /History unavailable/);
  }
  await Promise.all([expectFailure(), expectFailure()]);
  Assert.deepEqual(await cache.request(), links);
  Assert.equal(requests, 2);
});

add_task(async function test_expire_during_request() {
  const first = Promise.withResolvers();
  const links = [null, { url: "https://example.org/" }];
  let requests = 0;
  const cache = new LinksCache(() =>
    ++requests === 1 ? first.promise : links
  );

  const pending = cache.request();
  cache.expire();
  const refreshed = cache.request();
  first.reject(new Error("Request failed"));
  await Assert.rejects(pending, /Request failed/);

  const result = await refreshed;
  Assert.deepEqual(result, links);
  result[1].title = "Changed";
  Assert.equal((await cache.request())[1].title, undefined);
  Assert.equal(requests, 2);
});
