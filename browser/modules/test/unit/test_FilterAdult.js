/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/
 */

"use strict";

const { FilterAdult } = ChromeUtils.importESModule(
  "resource:///modules/FilterAdult.sys.mjs"
);

const { FilterAdultComponent } = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustFilterAdult.sys.mjs"
);

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

const FILTER_ADULT_ENABLED_PREF = "browser.places.filterAdult";
const TEST_ADULT_SITE_URL = "https://sub.some-adult-site.com/path";
const TEST_NON_ADULT_SITE_URL = "https://mozilla.org/";

/**
 * Tests that filtering doesn't strip out objects that don't include the
 * `url` property.
 */
add_task(async function test_defaults_to_include_unexpected_urls() {
  const empty = {};
  const result = FilterAdult.filter([empty]);
  Assert.equal(result.length, 1, "Did not filter any items.");
  Assert.equal(result[0], empty, "The items were not changed.");
});

/**
 * Tests that filtering doesn't strip out objects that include non-adult
 * URLs for the `url` property.
 */
add_task(async function test_does_not_filter_non_adult_urls() {
  const link = { url: TEST_NON_ADULT_SITE_URL };
  const result = FilterAdult.filter([link]);
  Assert.equal(result.length, 1, "Did not filter any items.");
  Assert.equal(result[0], link, "The items were unchanged.");
});

/**
 * Tests that isAdultUrl will return false for things that aren't technically
 * URLs.
 */
add_task(async function test_isAdultUrl_returns_false_for_unexpected_urls() {
  const result = FilterAdult.isAdultUrl("");
  Assert.ok(!result, "Invalid URLs are not considered adult.");
});

/**
 * Tests that isAdultUrl will return false for things that are not
 * adult URLs.
 */
add_task(async function test_isAdultUrl_returns_false_for_non_adult_urls() {
  const result = FilterAdult.isAdultUrl(TEST_NON_ADULT_SITE_URL);
  Assert.ok(!result, "Non-adult sites are not considered adult.");
});

add_task(function test_filter_by_base_domain() {
  const contains = sinon.stub(FilterAdultComponent.prototype, "contains");
  const adult = { url: TEST_ADULT_SITE_URL };
  const other = { url: TEST_NON_ADULT_SITE_URL };
  const missing = {};
  const links = [other, adult, missing];
  const enabled = Services.prefs.getBoolPref(FILTER_ADULT_ENABLED_PREF);
  try {
    contains.callsFake(domain => domain === "some-adult-site.com");
    Assert.ok(FilterAdult.isAdultUrl(adult.url));
    Assert.deepEqual(FilterAdult.filter(links), [other, missing]);

    Services.prefs.setBoolPref(FILTER_ADULT_ENABLED_PREF, false);
    contains.resetHistory();
    Assert.ok(!FilterAdult.isAdultUrl(adult.url));
    Assert.equal(FilterAdult.filter(links), links);
    Assert.ok(contains.notCalled);

    Services.prefs.setBoolPref(FILTER_ADULT_ENABLED_PREF, true);
    Assert.ok(FilterAdult.isAdultUrl(adult.url));
    Assert.deepEqual(FilterAdult.filter(links), [other, missing]);
  } finally {
    Services.prefs.setBoolPref(FILTER_ADULT_ENABLED_PREF, enabled);
    contains.restore();
  }
});
