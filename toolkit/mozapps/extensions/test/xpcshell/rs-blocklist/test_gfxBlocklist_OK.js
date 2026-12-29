/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether a machine which exactly matches the blocklist entry is
// successfully blocked.
// Uses test_gfxBlocklist.json

add_task(async function test_gfxBlocklist_OK() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk("../data/test_gfxBlocklist.json");
  let status = gfxInfo.getFeatureStatusStr("DX_NV12");
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");

  // Make sure unrelated features aren't affected
  status = gfxInfo.getFeatureStatusStr("DIRECT3D_9_LAYERS");
  Assert.equal(status, "STATUS_OK");

  const pref = "gfx.blacklist.dx.nv12";
  Assert.ok(Services.prefs.prefHasUserValue(pref));

  // Replacing the list with a rule for another device clears the cached block.
  await mockGfxBlocklistItems([
    {
      os: "Linux",
      vendor: "0xabcd",
      devices: ["0x2783"],
      feature: "DX_NV12",
      featureStatus: "BLOCKED_DRIVER_VERSION",
    },
  ]);
  Assert.ok(!Services.prefs.prefHasUserValue(pref));
  Assert.equal(gfxInfo.getFeatureStatusStr("DX_NV12"), "STATUS_OK");
});
