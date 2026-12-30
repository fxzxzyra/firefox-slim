"use strict";

/**
 * Set the findbar value to the given text, start a search for that text, and
 * return a promise that resolves when the find has completed.
 *
 * @param gBrowser tabbrowser to search in the current tab.
 * @param searchText text to search for.
 * @param highlightOn true if highlight mode should be enabled before searching.
 * @returns Promise resolves when find is complete.
 */
async function promiseFindFinished(gBrowser, searchText, highlightOn = false) {
  let findbar = await gBrowser.getFindBar();
  findbar.startFind(findbar.FIND_NORMAL);
  let highlightElement = findbar.getElement("highlight");
  if (highlightElement.checked != highlightOn) {
    highlightElement.click();
  }
  return new Promise(resolve => {
    executeSoon(() => {
      findbar._findField.value = searchText;

      let resultListener;
      // When highlighting is on the finder sends a second "FOUND" message after
      // the search wraps. This causes timing problems with e10s. waitMore
      // forces foundOrTimeout wait for the second "FOUND" message before
      // resolving the promise.
      let waitMore = highlightOn;
      let findTimeout = setTimeout(() => foundOrTimedout(null), 5000);
      let foundOrTimedout = function (aData) {
        if (aData !== null && waitMore) {
          waitMore = false;
          return;
        }
        if (aData === null) {
          info("Result listener not called, timeout reached.");
        }
        clearTimeout(findTimeout);
        findbar.browser?.finder.removeResultListener(resultListener);
        resolve();
      };

      resultListener = {
        onFindResult: foundOrTimedout,
        onCurrentSelection() {},
        onMatchesCountResult() {},
        onHighlightFinished() {},
      };
      findbar.browser.finder.addResultListener(resultListener);
      findbar._find();
    });
  });
}

/**
 * A wrapper for the findbar's method "close", which is not synchronous
 * because of animation.
 */
function closeFindbarAndWait(findbar) {
  return new Promise(resolve => {
    if (findbar.hidden) {
      resolve();
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      BrowserTestUtils.waitForMutationCondition(
        findbar,
        { attributes: true, attributeFilter: ["hidden"] },
        () => findbar.hidden
      ).then(resolve);
    } else {
      findbar.addEventListener("transitionend", function cont(aEvent) {
        if (aEvent.propertyName != "visibility") {
          return;
        }
        findbar.removeEventListener("transitionend", cont);
        resolve();
      });
    }
    let close = findbar.getElement("find-closebutton");
    close.doCommand();
  });
}

function pushPrefs(...aPrefs) {
  return new Promise(resolve => {
    SpecialPowers.pushPrefEnv({ set: aPrefs }, resolve);
  });
}

async function waitForTabBlockEvent(tab, expectBlocked) {
  if (tab.activeMediaBlocked != expectBlocked) {
    await BrowserTestUtils.waitForEvent(tab, "TabAttrModified", false, event =>
      event.detail.changed.includes("activemedia-blocked")
    );
  }
  is(tab.activeMediaBlocked, expectBlocked, "The tab reflects blocked media");
}

async function waitForTabPlayingEvent(tab, expectPlaying) {
  if (tab.soundPlaying != expectPlaying) {
    await BrowserTestUtils.waitForEvent(tab, "TabAttrModified", false, event =>
      event.detail.changed.includes("soundplaying")
    );
  }
  is(tab.soundPlaying, expectPlaying, "The tab reflects sound playback");
}

function playMediaForWakeLock(browser, id, { muted, volume } = {}) {
  return SpecialPowers.spawn(
    browser,
    [id, muted, volume],
    async (id, muted, volume) => {
      const media = content.document.getElementById(id);
      if (muted !== undefined) {
        media.muted = muted;
      }
      if (volume !== undefined) {
        media.volume = volume;
      }
      await media.play();
      ok(!media.paused, "Media is playing");
    }
  );
}

async function checkWakeLocksAcrossTabs(browser, originalTab, locks) {
  const tab = gBrowser.getTabForBrowser(browser);
  await waitForMediaWakeLocks(locks);
  await BrowserTestUtils.switchTab(gBrowser, originalTab);
  await waitForMediaWakeLocks({ ...locks, foreground: false });
  await BrowserTestUtils.switchTab(gBrowser, tab);
  await waitForMediaWakeLocks(locks);
}

async function waitForMediaWakeLocks({ audio, video, foreground = true }) {
  const locked = foreground ? "locked-foreground" : "locked-background";
  await waitForWakeLockState("audio-playing", audio ? locked : "unlocked");
  await waitForWakeLockState("video-playing", video ? locked : "unlocked");
}

async function waitForWakeLockState(topic, expected) {
  const manager = Cc["@mozilla.org/power/powermanagerservice;1"].getService(
    Ci.nsIPowerManagerService
  );
  if (manager.getWakeLockState(topic) != expected) {
    await new Promise(resolve => {
      const listener = {
        QueryInterface: ChromeUtils.generateQI(["nsIDOMMozWakeLockListener"]),
        callback(changedTopic, state) {
          if (changedTopic == topic && state == expected) {
            manager.removeWakeLockListener(listener);
            resolve();
          }
        },
      };
      manager.addWakeLockListener(listener);
    });
  }
  is(manager.getWakeLockState(topic), expected, `Wake lock for ${topic}`);
}

function getTestWebBasedURL(fileName, { crossOrigin = false } = {}) {
  const origin = crossOrigin ? "http://example.org" : "http://example.com";
  return (
    getRootDirectory(gTestPath).replace("chrome://mochitests/content", origin) +
    fileName
  );
}

// Capture the suggested name for Save Page As or a media context menu command.
async function getSuggestedSaveName(browser, selector, command) {
  const picker = SpecialPowers.MockFilePicker;
  picker.init();
  picker.returnValue = picker.returnCancel;
  const menu = document.getElementById("contentAreaContextMenu");
  try {
    const name = new Promise(resolve => {
      picker.afterOpenCallback = fp => resolve(fp.defaultString);
    });
    if (selector) {
      const shown = BrowserTestUtils.waitForEvent(menu, "popupshown");
      await BrowserTestUtils.synthesizeMouseAtCenter(
        selector,
        { type: "contextmenu", button: 2 },
        browser
      );
      await shown;
      document.getElementById(command).doCommand();
    } else {
      saveBrowser(browser);
    }
    return await name;
  } finally {
    picker.cleanup();
    if (selector && menu.state == "open") {
      const hidden = BrowserTestUtils.waitForEvent(menu, "popuphidden");
      menu.hidePopup();
      await hidden;
    }
  }
}
