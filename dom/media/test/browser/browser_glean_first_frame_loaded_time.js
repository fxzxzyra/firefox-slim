"use strict";

/**
 * This test is used to ensure that Glean probe 'first_frame_loaded' can be
 * recorded correctly in different situations.
 */

const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);
const expectedVideoDecoder = AppConstants.MOZ_FFVPX
  ? "ffvpx video decoder"
  : "ffmpeg video decoder";

const testCases = [
  {
    expected: {
      playback_type: "Non-MSE playback",
      video_codec: "video/vp9",
      resolution: "AV,240<h<=480",
      key_system: undefined,
      decoder_name: expectedVideoDecoder,
      is_hdr: false,
    },
    async run(tab) {
      await loadVideo(tab, { extraEvent: "mozfirstframeloadedprobe" });
    },
  },
  {
    expected: {
      playback_type: "Non-MSE playback",
      video_codec: "video/vp9",
      resolution: "V,576<h<=720",
      key_system: undefined,
      decoder_name: expectedVideoDecoder,
      is_hdr: true,
    },
    async run(tab) {
      await loadVideo(tab, {
        extraEvent: "mozfirstframeloadedprobe",
        loadHDR: true,
      });
    },
  },
  {
    expected: {
      playback_type: "MSE playback",
      video_codec: "video/vp9",
      resolution: "V,240<h<=480",
      key_system: undefined,
      decoder_name: expectedVideoDecoder,
      is_hdr: false,
    },
    async run(tab) {
      await loadMseVideo(tab, "mozfirstframeloadedprobe");
    },
  },
  {
    expected: {
      playback_type: "EME playback",
      video_codec: "video/vp9",
      resolution: "V,240<h<=480",
      key_system: "org.w3.clearkey",
      decoder_name: expectedVideoDecoder,
      is_hdr: false,
    },
    async run(tab) {
      await loadEmeVideo(tab, "mozfirstframeloadedprobe");
    },
  },
];

add_task(async function setTestPref() {
  await SpecialPowers.pushPrefEnv({
    set: [["media.testing-only-events", true]],
  });
});

add_task(async function testGleanMediaPlaybackFirstFrameLoaded() {
  for (let test of testCases) {
    Services.fog.testResetFOG();

    const expected = test.expected;
    info(`running test for '${expected.playback_type}'`);
    const tab = await openTab();
    try {
      await test.run(tab);
      await Services.fog.testFlushAllChildren();
    } finally {
      BrowserTestUtils.removeTab(tab);
    }

    info("checking the collected results");
    const events = Glean.mediaPlayback.firstFrameLoaded.testGetValue();
    if (!Services.telemetry.canRecordPrereleaseData) {
      // The probe runs for every playback type but must not record on release.
      Assert.ok(!events?.length, "No first-frame event on release");
      return;
    }
    const extra = events[0].extra;
    Assert.greater(
      parseInt(extra.first_frame_loaded_time),
      0,
      `Loading time (${extra.first_frame_loaded_time}) is correct`
    );
    is(
      extra.playback_type,
      expected.playback_type,
      `${extra.playback_type} is correct`
    );
    is(
      extra.video_codec,
      expected.video_codec,
      `${extra.video_codec} is correct`
    );
    is(extra.resolution, expected.resolution, `${extra.resolution} is correct`);
    is(extra.key_system, expected.key_system, `${extra.key_system} is correct`);
    ok(
      extra.decoder_name.startsWith(expected.decoder_name),
      `${extra.decoder_name} is correct`
    );
    is(
      extra.is_hdr === "true",
      expected.is_hdr,
      `HDR (${extra.is_hdr}) is correct`
    );
  }
});
