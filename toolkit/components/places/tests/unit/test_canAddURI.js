/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

// Tests which URI schemes and lengths nsINavHistoryService.canAddURI accepts.

const ADDABLE = [
  "http://example.com/",
  "https://example.com/",
];

const NOT_ADDABLE = [
  "about:smartpage",
  "about:smartpage?page=hotels_san_francisco_1.html",
  "about:smartpage?page=hotels_san_francisco_1.html#section",
  "about:SmartPage",
  "about:config",
  "about:smartpages",
  "about:blank",
  "chrome://browser/content/browser.xhtml",
  "resource://gre-resources/hiddenWindowMac.html",
  "data:,Hello%2C%20World!",
  "javascript:alert('hello world!');",
  "view-source:http://example.com/",
];

add_task(function test_canAddURI() {
  for (let spec of ADDABLE) {
    Assert.ok(
      PlacesUtils.history.canAddURI(Services.io.newURI(spec)),
      `${spec} can be stored`
    );
  }

  for (let spec of NOT_ADDABLE) {
    Assert.ok(
      !PlacesUtils.history.canAddURI(Services.io.newURI(spec)),
      `${spec} cannot be stored`
    );
  }
});

add_task(function test_canAddURI_maxUrlLength() {
  Services.prefs.setIntPref("browser.history.maxUrlLength", 32);

  Assert.ok(
    !PlacesUtils.history.canAddURI(
      Services.io.newURI(`https://example.com/${"a".repeat(64)}.html`)
    ),
    "URLs are subject to the maximum length"
  );

  Services.prefs.clearUserPref("browser.history.maxUrlLength");
});
