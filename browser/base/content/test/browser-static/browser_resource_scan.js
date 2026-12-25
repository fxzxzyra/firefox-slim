/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function test_application_resource_coverage() {
  const uris = await getApplicationResourceURIs([".mjs", ".css", ".json"]);
  const scanned = new Set(uris.map(uri => uri.spec));
  const resources = Services.io
    .getProtocolHandler("resource")
    .QueryInterface(Ci.nsIResProtocolHandler);
  const chromeRegistry = Cc["@mozilla.org/chrome/chrome-registry;1"].getService(
    Ci.nsIChromeRegistry
  );

  for (const spec of [
    "resource://gre/modules/AppConstants.sys.mjs",
    "chrome://browser/skin/browser.css",
    "resource://builtin-addons/webcompat/manifest.json",
  ]) {
    let uri = Services.io.newURI(spec);
    if (uri.schemeIs("chrome")) {
      uri = chromeRegistry.convertChromeURL(uri);
    }
    if (uri.schemeIs("resource")) {
      uri = Services.io.newURI(resources.resolveURI(uri));
    }
    Assert.ok(
      scanned.has(uri.spec),
      `Application resource scan includes ${spec}`
    );
  }
});
