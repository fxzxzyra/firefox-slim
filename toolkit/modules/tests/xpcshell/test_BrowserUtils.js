/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

const { BrowserUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/BrowserUtils.sys.mjs"
);

add_task(function test_getShareableURL() {
  // Some test suites, specifically android, don't have this setup properly -- so we add it manually
  if (!Preferences.get("services.sync.engine.tabs.filteredSchemes")) {
    Preferences.set(
      "services.sync.engine.tabs.filteredSchemes",
      "about|resource|chrome|file|blob|moz-extension|data"
    );
  }
  // Empty shouldn't be sendable
  Assert.ok(!BrowserUtils.getShareableURL(""));
  // Valid
  let good = Services.io.newURI("https://mozilla.org");
  Assert.ok(BrowserUtils.getShareableURL(good).equals(good));
  // Invalid
  Assert.ok(
    !BrowserUtils.getShareableURL(Services.io.newURI("file://path/to/pdf.pdf"))
  );

  // Invalid
  Assert.ok(
    !BrowserUtils.getShareableURL(
      Services.io.newURI(
        "data:application/json;base64,ewogICJ0eXBlIjogIm1haW4i=="
      )
    )
  );

  // Reader mode:
  if (AppConstants.platform !== "android") {
    let readerUrl = Services.io.newURI(
      "about:reader?url=" + encodeURIComponent("http://foo.com/")
    );
    Assert.equal(
      BrowserUtils.getShareableURL(readerUrl).spec,
      "http://foo.com/"
    );
  }
});

add_task(async function test_willLoadInBackground() {
  const TEST_DATA = [
    // where: "tab" and loadInBackgroundPref is on.
    {
      loadInBackgroundPref: false,
      where: "tab",
      expected: false,
    },
    {
      loadInBackgroundPref: false,
      where: "tab",
      params: { inBackground: true },
      expected: true,
    },
    {
      loadInBackgroundPref: false,
      where: "tab",
      params: { inBackground: false },
      expected: false,
    },
    {
      loadInBackgroundPref: false,
      where: "tab",
      params: { forceForeground: true },
      expected: false,
    },
    {
      loadInBackgroundPref: false,
      where: "tab",
      params: { forceForeground: false },
      expected: false,
    },
    // where: "tab" and loadInBackgroundPref is off.
    {
      loadInBackgroundPref: true,
      where: "tab",
      expected: true,
    },
    {
      loadInBackgroundPref: true,
      where: "tab",
      params: { inBackground: true },
      expected: true,
    },
    {
      loadInBackgroundPref: true,
      where: "tab",
      params: { inBackground: false },
      expected: false,
    },
    {
      loadInBackgroundPref: true,
      where: "tab",
      params: { forceForeground: true },
      expected: false,
    },
    {
      loadInBackgroundPref: true,
      where: "tab",
      params: { forceForeground: false },
      expected: true,
    },
    // where: "tabshifted" and loadInBackgroundPref is on.
    {
      loadInBackgroundPref: false,
      where: "tabshifted",
      expected: true,
    },
    {
      loadInBackgroundPref: false,
      where: "tabshifted",
      params: { inBackground: true },
      expected: false,
    },
    {
      loadInBackgroundPref: false,
      where: "tabshifted",
      params: { inBackground: false },
      expected: true,
    },
    {
      loadInBackgroundPref: false,
      where: "tabshifted",
      params: { forceForeground: true },
      expected: true,
    },
    {
      loadInBackgroundPref: false,
      where: "tabshifted",
      params: { forceForeground: false },
      expected: true,
    },
    // where: "tabshifted" and loadInBackgroundPref is off.
    {
      loadInBackgroundPref: true,
      where: "tabshifted",
      expected: false,
    },
    {
      loadInBackgroundPref: true,
      where: "tabshifted",
      params: { inBackground: true },
      expected: false,
    },
    {
      loadInBackgroundPref: true,
      where: "tabshifted",
      params: { inBackground: false },
      expected: true,
    },
    {
      loadInBackgroundPref: true,
      where: "tabshifted",
      params: { forceForeground: true },
      expected: true,
    },
    {
      loadInBackgroundPref: true,
      where: "tabshifted",
      params: { forceForeground: false },
      expected: false,
    },
    // where: other,
    {
      loadInBackgroundPref: true,
      where: "current",
      params: { inBackground: true },
      expected: false,
    },
  ];

  for (const { loadInBackgroundPref, where, params, expected } of TEST_DATA) {
    info(
      `Test for ${JSON.stringify({ loadInBackgroundPref, where, params, expected })}`
    );
    Services.prefs.setBoolPref(
      "browser.tabs.loadInBackground",
      loadInBackgroundPref
    );

    Assert.equal(BrowserUtils.willLoadInBackground(where, params), expected);

    Services.prefs.clearUserPref("browser.tabs.loadInBackground");
  }
});
