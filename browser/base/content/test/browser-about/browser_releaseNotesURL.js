/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(function test_releaseNotesURLs() {
  const defaults = Services.prefs.getDefaultBranch("");
  const prefs = ["app.releaseNotesURL", "app.releaseNotesURL.aboutDialog"];
  const urls = prefs.map(pref => defaults.getStringPref(pref, ""));

  if (!urls.some(Boolean)) {
    Assert.ok(
      !AppConstants.MOZ_OFFICIAL_BRANDING,
      "Official builds must provide release notes"
    );
    return;
  }

  for (const [index, url] of urls.entries()) {
    const pref = prefs[index];
    Assert.ok(url, `Expected a release notes URL for ${pref}`);
    const target = new URL(Services.urlFormatter.formatURL(url));
    Assert.equal(target.origin, "https://www.firefox.com", pref);
    Assert.ok(!/%[A-Z_]+%/.test(target.href), `Resolved all tokens in ${pref}`);
  }
});
