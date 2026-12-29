/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/
 */

// Test whether a machine which exactly matches the blocklist entry is
// successfully blocked.
// Uses test_gfxBlocklist_AllOS.json

add_task(async function test_gfxBlocklist_Version() {
  const gfxInfo = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);

  gfxInfo.QueryInterface(Ci.nsIGfxInfoDebug);

  gfxInfo.spoofVendorID("0xabcd");
  gfxInfo.spoofDeviceID("0x1234");

  createAppInfo("xpcshell@tests.mozilla.org", "XPCShell", "15.0", "8");
  await promiseStartupManager();

  await mockGfxBlocklistItemsFromDisk("../data/test_gfxBlocklist_AllOS.json");
  const failureId = {};
  let status;

  status = gfxInfo.getFeatureStatusStr("DX_NV12", failureId);
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");
  Assert.equal(failureId.value, "FEATURE_FAILURE_DL_BLOCKLIST_g1");

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_9_LAYERS", failureId);
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");
  Assert.equal(failureId.value, "FEATURE_FAILURE_DL_BLOCKLIST_g2");

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_10_LAYERS", failureId);
  Assert.equal(status, "STATUS_OK");
  Assert.equal(failureId.value, "");

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_10_1_LAYERS", failureId);
  Assert.equal(status, "STATUS_OK");
  Assert.equal(failureId.value, "");

  status = gfxInfo.getFeatureStatusStr("OPENGL_LAYERS");
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");

  status = gfxInfo.getFeatureStatusStr("WEBGL_OPENGL", failureId);
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");
  Assert.equal(failureId.value, "FEATURE_FAILURE_DL_BLOCKLIST_g11");

  status = gfxInfo.getFeatureStatusStr("WEBGL_ANGLE", failureId);
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");
  Assert.equal(failureId.value, "FEATURE_FAILURE_DL_BLOCKLIST_NO_ID");

  status = gfxInfo.getFeatureStatusStr("WEBGL2", failureId);
  Assert.equal(status, "BLOCKED_DRIVER_VERSION");
  Assert.equal(failureId.value, "FEATURE_FAILURE_DL_BLOCKLIST_NO_ID");

  status = gfxInfo.getFeatureStatusStr(
    "WEBRTC_HW_ACCELERATION_H264",
    failureId
  );
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr(
    "WEBRTC_HW_ACCELERATION_ENCODE",
    failureId
  );
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr(
    "WEBRTC_HW_ACCELERATION_DECODE",
    failureId
  );
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_11_LAYERS", failureId);
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr("HARDWARE_VIDEO_DECODING", failureId);
  if (status != "STATUS_OK") {
    // Linux test suite is running on SW OpenGL backend and we disable
    // HW video decoding there.
    Assert.equal(status, "BLOCKED_PLATFORM_TEST");
    Assert.equal(failureId.value, "FEATURE_FAILURE_VIDEO_DECODING_TEST_FAILED");
  } else {
    Assert.equal(status, "STATUS_OK");
  }

  status = gfxInfo.getFeatureStatusStr("DIRECT3D_11_ANGLE", failureId);
  Assert.equal(status, "STATUS_OK");

  status = gfxInfo.getFeatureStatusStr("DX_INTEROP2", failureId);
  Assert.equal(status, "STATUS_OK");
});
