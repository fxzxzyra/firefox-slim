/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */
"use strict";

const { SiteDataManager } = ChromeUtils.importESModule(
  "resource:///modules/SiteDataManager.sys.mjs"
);
const { SiteDataTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/SiteDataTestUtils.sys.mjs"
);

const EXAMPLE_ORIGIN = "https://www.example.com";
const EXAMPLE_ORIGIN_2 = "https://example.org";

add_task(function setup() {
  do_get_profile();
});

add_task(async function testSiteDataAcrossContainers() {
  SiteDataTestUtils.addToCookies({
    origin: EXAMPLE_ORIGIN,
    name: "foo1",
    value: "bar1",
    originAttributes: { userContextId: "1" },
  });
  SiteDataTestUtils.addToCookies({
    origin: EXAMPLE_ORIGIN,
    name: "foo2",
    value: "bar2",
    originAttributes: { userContextId: "2" },
  });
  SiteDataTestUtils.addToCookies({
    origin: EXAMPLE_ORIGIN,
    name: "foo3",
    value: "bar3",
    originAttributes: { userContextId: "2" },
  });
  SiteDataTestUtils.addToCookies({
    origin: EXAMPLE_ORIGIN_2,
    name: "foo",
    value: "bar",
    originAttributes: { userContextId: "3" },
  });

  await SiteDataTestUtils.addToIndexedDB(
    EXAMPLE_ORIGIN + "^userContextId=1",
    4096
  );
  await SiteDataTestUtils.addToIndexedDB(
    EXAMPLE_ORIGIN_2 + "^userContextId=3",
    2048
  );

  await SiteDataManager.updateSites();

  const sites = await SiteDataManager.getSites();
  const site = await SiteDataManager.getSite("www.example.com");
  Assert.equal(sites.length, 2, "Containers are grouped by site");
  Assert.deepEqual(
    site,
    sites.find(entry => entry.baseDomain == "example.com"),
    "Page info and settings report the same site data"
  );
  Assert.equal(site.cookieCount, 3, "Cookies from both containers are counted");
  Assert.greater(site.usage, 4096, "Container storage contributes to usage");
  Assert.greater(
    site.lastAccessed.getTime(),
    0,
    "Container access is recorded"
  );

  await SiteDataManager.remove(site.baseDomain);
  Assert.equal(await SiteDataManager.getSite("example.com"), null);
  Assert.ok(!(await SiteDataManager.hasSiteData("www.example.com")));
  const otherSite = await SiteDataManager.getSite("example.org");
  Assert.equal(otherSite.cookieCount, 1, "Other sites keep their cookies");
  Assert.greater(otherSite.usage, 2048, "Other sites keep their storage");

  await SiteDataTestUtils.clear();
});

// Regression test for Bug 2041131: SiteDataManager.hasSiteData must return
// true when the only cookies for a host live inside a container. The shield
// icon's "Clear cookies and site data" button is gated on this.
add_task(async function testHasSiteDataForContainerCookies() {
  Assert.equal(
    await SiteDataManager.hasSiteData("www.example.com"),
    false,
    "hasSiteData returns false when no data exists"
  );

  SiteDataTestUtils.addToCookies({
    origin: EXAMPLE_ORIGIN,
    name: "container-only",
    value: "v",
    originAttributes: { userContextId: "1" },
  });

  Assert.equal(
    await SiteDataManager.hasSiteData("www.example.com"),
    true,
    "hasSiteData finds cookies stored in a non-default container"
  );

  Assert.equal(
    await SiteDataManager.hasSiteData("no-data.example"),
    false,
    "hasSiteData returns false for a host with no data"
  );

  await SiteDataTestUtils.clear();
});
