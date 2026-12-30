/**
 * Test if wakelock can be required correctly when we play web audio. The
 * wakelock should only be required when web audio is audible.
 */

add_task(async function testCheckAudioWakelockWhenChangeTabVisibility() {
  await checkWakelockWhenChangeTabVisibility({
    description: "playing audible web audio",
    needLock: true,
  });
  await checkWakelockWhenChangeTabVisibility({
    description: "suspended web audio",
    additionalParams: {
      suspend: true,
    },
    needLock: false,
  });
});

add_task(
  async function testBrieflyAudibleAudioContextReleasesAudioWakeLockWhenInaudible() {
    await BrowserTestUtils.withNewTab("about:blank", async browser => {
      // Listen before starting the short sound so we catch its initial lock.
      await Promise.all([
        waitForWakeLockState("audio-playing", "locked-foreground"),
        createWebAudioDocument(browser, { stopTimeOffset: 0.1 }),
      ]);
      await waitForWakeLockState("video-playing", "unlocked");
      await waitForMediaWakeLocks({ audio: false, video: false });
    });
  }
);

async function checkWakelockWhenChangeTabVisibility({
  description,
  additionalParams,
  needLock,
}) {
  const originalTab = gBrowser.selectedTab;
  const locks = { audio: needLock, video: false };
  info(description);
  await BrowserTestUtils.withNewTab("about:blank", async browser => {
    await createWebAudioDocument(browser, additionalParams);
    await checkWakeLocksAcrossTabs(browser, originalTab, locks);
  });
}

function createWebAudioDocument(browser, { stopTimeOffset, suspend } = {}) {
  return SpecialPowers.spawn(
    browser,
    [suspend, stopTimeOffset],
    async (suspend, stopTimeOffset) => {
      // Create an oscillatorNode to produce sound.
      content.ac = new content.AudioContext();
      const ac = content.ac;
      const dest = ac.destination;
      const source = new content.OscillatorNode(ac);
      source.start(ac.currentTime);
      source.connect(dest);

      if (stopTimeOffset) {
        source.stop(ac.currentTime + stopTimeOffset);
      }

      if (suspend) {
        await content.ac.suspend();
      } else {
        while (ac.state != "running") {
          info(`wait until AudioContext starts running`);
          await new Promise(r => (ac.onstatechange = r));
        }
        info("AudioContext is running");
      }
    }
  );
}
