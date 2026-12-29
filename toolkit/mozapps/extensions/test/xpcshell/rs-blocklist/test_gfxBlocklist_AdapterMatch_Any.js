/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether entries with adapterMatch ANY are matched against either the
// primary or the secondary adapter.
// Uses test_gfxBlocklist_AdapterMatch.json

add_task(async function test_gfxBlocklist_AdapterMatch_Any() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");
  gfxInfo.spoofDriverVersion("8.52.322.2201");
  gfxInfo.spoofVendorID2("0xdcba");
  gfxInfo.spoofDeviceID2("0x5678");
  gfxInfo.spoofDriverVersion2("8.52.322.2201");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk(
    "../data/test_gfxBlocklist_AdapterMatch.json"
  );
  // Matches via the secondary adapter.
  let status = gfxInfo.getFeatureStatusStr("CANVAS2D_ACCELERATION");
  Assert.equal(status, "BLOCKED_DEVICE");

  // Matches via the primary adapter.
  status = gfxInfo.getFeatureStatusStr("WEBRENDER");
  Assert.equal(status, "BLOCKED_DEVICE");
});
