/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether a machine which differs only on device ID, but otherwise
// exactly matches the blocklist entry, is not blocked.
// Uses test_gfxBlocklist.json

add_task(async function test_gfxBlocklist_Device() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x9876");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk("../data/test_gfxBlocklist.json");
  let status = gfxInfo.getFeatureStatusStr("DX_NV12");
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_9_LAYERS");
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr("CANVAS2D_ACCELERATION");
  Assert.equal(status, "STATUS_OK");
});
