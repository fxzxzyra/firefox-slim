ChromeUtils.defineESModuleGetters(this, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  PlacesTestUtils: "resource://testing-common/PlacesTestUtils.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

/**
 * Wait for a <notification> to be closed then call the specified callback.
 */
function waitForNotificationClose(notification, cb) {
  let observer = new MutationObserver(function onMutatations(mutations) {
    for (let mutation of mutations) {
      for (let i = 0; i < mutation.removedNodes.length; i++) {
        let node = mutation.removedNodes.item(i);
        if (node != notification) {
          continue;
        }
        observer.disconnect();
        cb();
      }
    }
  });
  observer.observe(notification.control.stack, { childList: true });
}

function closeAllNotifications() {
  if (!gNotificationBox.currentNotification) {
    return Promise.resolve();
  }

  return new Promise(resolve => {
    for (let notification of gNotificationBox.allNotifications) {
      waitForNotificationClose(notification, function () {
        if (gNotificationBox.allNotifications.length === 0) {
          resolve();
        }
      });
      notification.close();
    }
  });
}

function whenDelayedStartupFinished(aWindow, aCallback) {
  Services.obs.addObserver(function observer(aSubject, aTopic) {
    if (aWindow == aSubject) {
      Services.obs.removeObserver(observer, aTopic);
      executeSoon(aCallback);
    }
  }, "browser-delayed-startup-finished");
}

/**
 * Allows setting focus on a window, and waiting for that window to achieve
 * focus.
 *
 * @param aWindow
 *        The window to focus and wait for.
 *
 * @returns {Promise<void>}
 *   Resolved when the window is focused.
 */
function promiseWaitForFocus(aWindow) {
  return new Promise(resolve => {
    waitForFocus(resolve, aWindow);
  });
}

function createTemporarySaveDirectory() {
  const dir = Services.dirsvc.get("TmpD", Ci.nsIFile);
  dir.append("testsavedir");
  dir.createUnique(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
  return dir;
}

function pushPrefs(...aPrefs) {
  return SpecialPowers.pushPrefEnv({ set: aPrefs });
}

function popPrefs() {
  return SpecialPowers.popPrefEnv();
}

function promiseWindowClosed(win) {
  let promise = BrowserTestUtils.domWindowClosed(win);
  win.close();
  return promise;
}

function is_element_visible(element, msg) {
  isnot(element, null, "Element should not be null, when checking visibility");
  ok(BrowserTestUtils.isVisible(element), msg || "Element should be visible");
}

function promisePopupShown(popup) {
  return BrowserTestUtils.waitForPopupEvent(popup, "shown");
}

function promisePopupHidden(popup) {
  return BrowserTestUtils.waitForPopupEvent(popup, "hidden");
}

async function loadBadCertPage(url, feltPrivacy = false) {
  let loaded = BrowserTestUtils.waitForErrorPage(gBrowser.selectedBrowser);
  BrowserTestUtils.startLoadingURIString(gBrowser.selectedBrowser, url);
  await loaded;

  await SpecialPowers.spawn(
    gBrowser.selectedBrowser,
    [feltPrivacy],
    async isFeltPrivacy => {
      if (isFeltPrivacy) {
        let netErrorCard =
          content.document.querySelector("net-error-card").wrappedJSObject;
        await netErrorCard.getUpdateComplete();
        netErrorCard.advancedButton.click();
        await ContentTaskUtils.waitForCondition(() => {
          return (
            netErrorCard.exceptionButton &&
            !netErrorCard.exceptionButton.disabled
          );
        }, "Waiting for exception button");
        netErrorCard.exceptionButton.click();
      } else {
        content.document.getElementById("exceptionDialogButton").click();
      }
    }
  );
  await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
}

function placeDropTargetInNavBar(id) {
  const placement = CustomizableUI.getPlacementOfWidget(id);
  if (placement?.area !== CustomizableUI.AREA_NAVBAR) {
    CustomizableUI.addWidgetToArea(id, CustomizableUI.AREA_NAVBAR, 0);
    registerCleanupFunction(() => {
      if (placement) {
        CustomizableUI.addWidgetToArea(id, placement.area, placement.position);
      } else {
        CustomizableUI.removeWidgetFromArea(id);
      }
    });
  }
  CustomizableUI.ensureWidgetPlacedInWindow(id, window);
}

function dropOnToolbarButton(button, data, effect) {
  // synthesizeDrop also triggers the source element.
  const source = document.getElementById("back-button");
  EventUtils.synthesizeDrop(source, button, data, effect, window);
}

async function clickNavBarEdge(edge) {
  if (window.windowState != window.STATE_MAXIMIZED) {
    let maximized = BrowserTestUtils.waitForEvent(window, "sizemodechange");
    window.maximize();
    await maximized;
    registerCleanupFunction(async () => {
      let restored = BrowserTestUtils.waitForEvent(window, "sizemodechange");
      window.restore();
      await restored;
    });
  }

  is(window.windowState, window.STATE_MAXIMIZED, "Window is maximized");
  let y = await window.promiseDocumentFlushed(() => {
    let rect = document.getElementById("nav-bar").getBoundingClientRect();
    return rect.top + Math.floor(rect.height / 2);
  });
  let rtl = document.documentElement.matches(":dir(rtl)");
  let x = (edge == "start") == rtl ? window.innerWidth - 1 : 0;
  EventUtils.synthesizeMouseAtPoint(x, y, {}, window);
}
