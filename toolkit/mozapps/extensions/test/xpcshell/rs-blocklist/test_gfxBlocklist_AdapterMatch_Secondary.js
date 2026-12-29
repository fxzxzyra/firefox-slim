/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether entries with adapterMatch SECONDARY are matched against the
// secondary adapter, and only against the secondary adapter.
// Uses test_gfxBlocklist_AdapterMatch.json

add_task(async function test_gfxBlocklist_AdapterMatch_Secondary() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");
  gfxInfo.spoofDriverVersion("300.52.322.2201");
  gfxInfo.spoofVendorID2("0xdcba");
  gfxInfo.spoofDeviceID2("0x5678");
  gfxInfo.spoofDriverVersion2("300.52.322.2201");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk(
    "../data/test_gfxBlocklist_AdapterMatch.json"
  );
  // Matches the secondary adapter.
  let status = gfxInfo.getFeatureStatusStr("DX_NV12");
  Assert.equal(status, "BLOCKED_DEVICE");

  // Matches the primary adapter only, so it must not block.
  status = gfxInfo.getFeatureStatusStr("DIRECT3D_9_LAYERS");
  Assert.equal(status, "STATUS_OK");

  // No adapterMatch, so it defaults to the primary adapter and must not
  // block on the secondary adapter's IDs.
  status = gfxInfo.getFeatureStatusStr("WEBRENDER_PARTIAL_PRESENT");
  Assert.equal(status, "STATUS_OK");
});
