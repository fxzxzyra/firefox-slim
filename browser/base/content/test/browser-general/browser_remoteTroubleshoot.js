/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { PermissionTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PermissionTestUtils.sys.mjs"
);

const TEST_URL_TAIL =
  "example.com/browser/browser/base/content/test/browser-general/test_remoteTroubleshoot.html";
const TEST_URI_GOOD = Services.io.newURI("https://" + TEST_URL_TAIL);
const TEST_URI_BAD = Services.io.newURI("http://" + TEST_URL_TAIL);

function promiseNewChannelResponse(uri) {
  return BrowserTestUtils.withNewTab(uri.spec, browser =>
    SpecialPowers.spawn(browser, [], async () => {
      return Cu.waiveXrays(content).remoteTroubleShootingResult;
    })
  );
}

add_task(async function () {
  // We haven't set a permission yet - so even the "good" URI should fail.
  let got = await promiseNewChannelResponse(TEST_URI_GOOD);
  // Should return an error.
  Assert.strictEqual(
    got.errno,
    2,
    "should have failed with errno 2, no such channel"
  );

  // Add a permission manager entry for our URI.
  PermissionTestUtils.add(
    TEST_URI_GOOD,
    "remote-troubleshooting",
    Services.perms.ALLOW_ACTION
  );
  registerCleanupFunction(() => {
    PermissionTestUtils.remove(TEST_URI_GOOD, "remote-troubleshooting");
  });

  // Try again - now we are expecting a response with the actual data.
  got = await promiseNewChannelResponse(TEST_URI_GOOD);

  // Check some keys we expect to always get.
  Assert.ok(got.addons, "should have addons");
  Assert.ok(got.graphics, "should have graphics");

  // Check we have channel and build ID info:
  Assert.equal(
    got.application.buildID,
    Services.appinfo.appBuildID,
    "should have correct build ID"
  );

  const { UpdateUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/UpdateUtils.sys.mjs"
  );
  Assert.equal(
    got.application.updateChannel,
    UpdateUtils.UpdateChannel,
    "should have correct update channel"
  );

  // And check some keys we know we decline to return.
  for (const key of ["modifiedPreferences", "printingPreferences", "crashes"]) {
    Assert.ok(!Object.hasOwn(got, key), `Response must omit ${key}`);
  }

  // Now a http:// URI - should receive an error
  got = await promiseNewChannelResponse(TEST_URI_BAD);
  Assert.strictEqual(
    got.errno,
    2,
    "should have failed with errno 2, no such channel"
  );
});
