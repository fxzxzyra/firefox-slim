/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether new OS versions are matched properly.
// Uses test_gfxBlocklist_OSVersionEx.json

add_task(async function test_gfxBlocklist_OSVersionEx_match() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofDriverVersion("50.52.322.2201");
  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");
  gfxInfo.spoofOSVersionEx(5, 8, 3, 2000);

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk(
    "../data/test_gfxBlocklist_OSVersionEx.json"
  );
  let status = gfxInfo.getFeatureStatusStr("WEBRENDER");
  Assert.equal(status, "BLOCKED_DEVICE");
  status = gfxInfo.getFeatureStatusStr("WEBRENDER_PARTIAL_PRESENT");
  Assert.equal(status, "STATUS_OK");
});
