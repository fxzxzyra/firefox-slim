/**
 * Check the provider and process used by Linux software encoders.
 */
const { AppConstants } = SpecialPowers.ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);

// Software codecs always run in the content process. See bug 2062611.
const SOFTWARE_VIDEO_CODECS = {
  process: "content",
  hardwareAcceleration: "prefer-software",
  isVideo: true,
  encoder: AppConstants.MOZ_FFVPX
    ? "ffvpx software video encoder"
    : "ffmpeg software video encoder",
  codecConfigs: [
    { codec: "av01.0.04M.08" }, // av1
    { codec: "vp8" }, // vp8
    { codec: "vp09.00.10.08" }, // vp9
  ],
};

const SOFTWARE_AUDIO_CODECS = {
  process: "content",
  hardwareAcceleration: "no-preference",
  isVideo: false,
  encoder: AppConstants.MOZ_FFVPX
    ? "ffvpx audio encoder"
    : "ffmpeg audio encoder",
  codecConfigs: [
    { codec: "opus" }, // opus
  ],
};

const SOFTWARE_CODECS = [SOFTWARE_VIDEO_CODECS, SOFTWARE_AUDIO_CODECS];

async function testWebCodecsEncodingProcess() {
  for (const test of SOFTWARE_CODECS) {
    for (const codecConfig of test.codecConfigs) {
      let encoder;
      try {
        encoder = createEncoder(
          codecConfig,
          test.hardwareAcceleration,
          test.isVideo
        );
        await assertRunningProcessAndEncoderName(
          encoder,
          test.process,
          test.encoder
        );
      } catch (e) {
        ok(false, `Testing '${codecConfig.codec}' hit exception '${e}'`);
      } finally {
        if (encoder && encoder.state !== "closed") {
          encoder.close();
        }
      }
    }
  }
}

// Following are helper functions
function createEncoder(baseConfig, hardwareAcceleration, isVideo) {
  let encoder;
  let config;
  const init = { output: () => {}, error: () => {} };
  if (isVideo) {
    encoder = new VideoEncoder(init);
    config = {
      hardwareAcceleration,
      width: 640,
      height: 480,
      ...baseConfig,
    };
  } else {
    encoder = new AudioEncoder(init);
    config = {
      sampleRate: 48000,
      numberOfChannels: 1,
      ...baseConfig,
    };
  }
  try {
    encoder.configure(config);
  } catch (error) {
    if (encoder.state !== "closed") {
      encoder.close();
    }
    throw error;
  }
  return encoder;
}

async function assertRunningProcessAndEncoderName(
  encoder,
  expectedProcess,
  expectedEncoder
) {
  const debugInfo = await SpecialPowers.wrap(encoder).mozRequestDebugInfo();
  const encoderName = debugInfo.encoderName;

  const isExpectedEncoder = encoderName.includes(expectedEncoder);
  ok(
    isExpectedEncoder,
    `Playback running by encoder '${encoderName}', expected '${expectedEncoder}'`
  );

  // The content process does not include the process name in the encoder name.
  const process =
    encoderName.match(/\((RDD|GPU|Utility Generic)\)$/)?.[1] ?? "content";
  const isExpectedProcess = process === expectedProcess;
  ok(
    isExpectedProcess,
    `Playback running in process '${encoderName}', expected '${expectedProcess}'`
  );
}
