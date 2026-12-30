/* Any copyright is dedicated to the Public Domain.
http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const kPref = "browser.sessionstore.privacy_level";

// Collect data from all sites (http and https).
const PRIVACY_NONE = 0;
// Collect data from unencrypted sites (http), only.
const PRIVACY_ENCRYPTED = 1;
// Collect no data.
const PRIVACY_FULL = 2;

const { PrivacyLevel } = ChromeUtils.importESModule(
  "resource://gre/modules/sessionstore/PrivacyLevel.sys.mjs"
);

const { PrivacyFilter } = ChromeUtils.importESModule(
  "resource://gre/modules/sessionstore/PrivacyFilter.sys.mjs"
);

const kFormInsecureData = {
  url: "http://example.com/",
  other: "hello",
};

const kFormSecureData = {
  url: "https://example.com/",
  other: "secure hello",
};

registerCleanupFunction(() => Services.prefs.clearUserPref(kPref));

add_task(function test_privacy_levels() {
  for (const [level, allowHttp, allowHttps] of [
    [PRIVACY_NONE, true, true],
    [PRIVACY_ENCRYPTED, true, false],
    [PRIVACY_FULL, false, false],
  ]) {
    Services.prefs.setIntPref(kPref, level);
    Assert.equal(PrivacyFilter.filterFormData({}), null);
    Assert.equal(PrivacyFilter.filterFormData(null), null);
    for (const [form, allowed] of [
      [kFormInsecureData, allowHttp],
      [kFormSecureData, allowHttps],
    ]) {
      Assert.equal(PrivacyLevel.check(form.url), allowed);
      Assert.deepEqual(
        PrivacyFilter.filterFormData(form),
        allowed ? form : null
      );
      const storage = { [form.url]: { key: "value" } };
      Assert.deepEqual(
        PrivacyFilter.filterSessionStorageData(storage),
        allowed ? storage : null
      );
      Assert.equal(
        PrivacyFilter.filterCanonicalUrl(form.url),
        allowed ? form.url : null
      );
    }
  }
});

add_task(function test_filtered_frame_positions() {
  Services.prefs.setIntPref(kPref, PRIVACY_ENCRYPTED);
  const blocked = { ...kFormSecureData, children: [kFormInsecureData] };
  const data = { children: [blocked, null, kFormInsecureData] };
  Assert.deepEqual(PrivacyFilter.filterFormData(data), {
    children: [null, null, kFormInsecureData],
  });
  Assert.equal(PrivacyFilter.filterFormData({ children: [blocked] }), null);
  Assert.equal(data.children[0], blocked, "Filtering preserves the input tree");
});

add_task(function test_private_window_selection() {
  const privateWindow = { isPrivate: true };
  const normalWindow = { isPrivate: false };
  const state = {
    windows: [privateWindow, normalWindow, privateWindow],
    selectedWindow: 2,
    _closedWindows: [normalWindow, privateWindow],
  };
  PrivacyFilter.filterPrivateWindowsAndTabs(state);
  Assert.deepEqual(state.windows, [normalWindow]);
  Assert.deepEqual(state._closedWindows, [normalWindow]);
  Assert.equal(state.selectedWindow, 1);

  state.windows.unshift(privateWindow);
  state.selectedWindow = 0;
  PrivacyFilter.filterPrivateWindowsAndTabs(state);
  Assert.equal(state.selectedWindow, 0);
});
