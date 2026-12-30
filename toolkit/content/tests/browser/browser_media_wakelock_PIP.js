/**
 * Test the wakelock usage for video being used in the picture-in-picture (PIP)
 * mode. When video is playing in PIP window, we would always request a video
 * wakelock, and request audio wakelock only when video is audible.
 */
add_task(async function testCheckWakelockForPIPVideo() {
  await checkWakelockWhenChangeTabVisibility({
    description: "playing a PIP video",
    lockAudio: true,
    lockVideo: true,
  });
  await checkWakelockWhenChangeTabVisibility({
    description: "playing a muted PIP video",
    additionalParams: {
      muted: true,
    },
    lockAudio: false,
    lockVideo: true,
  });
  await checkWakelockWhenChangeTabVisibility({
    description: "playing a volume=0 PIP video",
    additionalParams: {
      volume: 0.0,
    },
    lockAudio: false,
    lockVideo: true,
  });
});

/**
 * Following are helper functions and variables.
 */
const PAGE_URL =
  "https://example.com/browser/toolkit/content/tests/browser/file_video.html";
const TEST_VIDEO_ID = "v";

// Import this in order to use `triggerPictureInPicture()`.
Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/toolkit/components/pictureinpicture/tests/head.js",
  this
);

async function checkWakelockWhenChangeTabVisibility({
  description,
  additionalParams,
  lockAudio,
  lockVideo,
}) {
  const originalTab = gBrowser.selectedTab;
  const locks = { audio: lockAudio, video: lockVideo };
  info(description);
  await BrowserTestUtils.withNewTab(PAGE_URL, async browser => {
    const tab = gBrowser.getTabForBrowser(browser);
    const pipWindow = await triggerPictureInPicture(browser, TEST_VIDEO_ID);
    try {
      await playMediaForWakeLock(browser, TEST_VIDEO_ID, additionalParams);
      await waitForMediaWakeLocks(locks);

      // The visible picture-in-picture window keeps the locks in the foreground.
      await BrowserTestUtils.switchTab(gBrowser, originalTab);
      await waitForMediaWakeLocks(locks);

      await SpecialPowers.spawn(browser, [TEST_VIDEO_ID], id => {
        content.document.getElementById(id).pause();
      });
      await waitForMediaWakeLocks({ audio: false, video: false });

      await playMediaForWakeLock(browser, TEST_VIDEO_ID);
      await waitForMediaWakeLocks(locks);

      await BrowserTestUtils.switchTab(gBrowser, tab);
      await waitForMediaWakeLocks(locks);
    } finally {
      await BrowserTestUtils.closeWindow(pipWindow);
    }
  });
}
