/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether a machine which exactly matches the blocklist entry is
// successfully blocked.
// Uses test_gfxBlocklist.json

add_task(async function test_gfxBlocklist_No_Comparison() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x6666");
  gfxInfo.spoofDriverVersion("8.52.322.2201");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk("../data/test_gfxBlocklist.json");
  let status = gfxInfo.getFeatureStatusStr("DX_NV12");
  Assert.equal(status, "BLOCKED_DEVICE");

  status = gfxInfo.getFeatureStatusStr("WEBRENDER");
  Assert.equal(status, "BLOCKED_DEVICE");

  // Make sure unrelated features aren't affected
  status = gfxInfo.getFeatureStatusStr("DIRECT3D_9_LAYERS");
  Assert.equal(status, "STATUS_OK");
});
