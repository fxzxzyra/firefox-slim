/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Uses test_gfxBlocklist_refreshRateStatus.json

add_task(async function test_gfxBlocklist_refreshRateStatus_match() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofDriverVersion("58.52.322.2201");
  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");

  gfxInfo.spoofMonitorInfo(2, 60, 60);

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "3", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk(
    "../data/test_gfxBlocklist_refreshRateStatus.json"
  );
  let status = gfxInfo.getFeatureStatusStr("WEBRENDER");
  Assert.equal(status, "BLOCKED_DEVICE");
  status = gfxInfo.getFeatureStatusStr("WEBRENDER_PARTIAL_PRESENT");
  Assert.equal(status, "STATUS_OK");
});
