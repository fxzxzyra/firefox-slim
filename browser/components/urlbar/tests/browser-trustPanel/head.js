/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

Services.scriptloader.loadSubScript(
  "chrome://mochitests/content/browser/browser/components/urlbar/tests/browser/head-common.js",
  this
);

registerCleanupFunction(async () => {
  await UrlbarTestUtils.promisePopupClose(window);
});

async function loadBadCertPage(url) {
  const loaded = BrowserTestUtils.waitForErrorPage(gBrowser.selectedBrowser);
  const loadFlagsSkipCache =
    Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_PROXY |
    Ci.nsIWebNavigation.LOAD_FLAGS_BYPASS_CACHE;
  BrowserTestUtils.startLoadingURIString(
    gBrowser.selectedBrowser,
    url,
    loadFlagsSkipCache
  );
  await loaded;
  await SpecialPowers.spawn(gBrowser.selectedBrowser, [], async () => {
    const netErrorCard =
      content.document.querySelector("net-error-card").wrappedJSObject;
    await netErrorCard.getUpdateComplete();
    EventUtils.synthesizeMouseAtCenter(
      netErrorCard.advancedButton,
      {},
      content
    );
    await ContentTaskUtils.waitForCondition(() => {
      return (
        netErrorCard.exceptionButton && !netErrorCard.exceptionButton.disabled
      );
    }, "Waiting for exception button");
    netErrorCard.exceptionButton.scrollIntoView(true);
    EventUtils.synthesizeMouseAtCenter(
      netErrorCard.exceptionButton,
      {},
      content
    );
  });
  await BrowserTestUtils.browserLoaded(gBrowser.selectedBrowser);
}

async function toggleETP(tab) {
  const win = tab.ownerGlobal;
  await UrlbarTestUtils.openTrustPanel(win);
  const reloaded = BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  EventUtils.synthesizeMouseAtCenter(
    win.document.getElementById("trustpanel-toggle"),
    {},
    win
  );
  await reloaded;
}

async function openTrackerList(win = window) {
  let listShown = BrowserTestUtils.waitForEvent(
    win.document.getElementById("trustpanel-blockerView"),
    "ViewShown"
  );
  const button = win.document.getElementById("trustpanel-blocker-see-all");
  await TestUtils.waitForCondition(
    () => BrowserTestUtils.isVisible(button),
    "Waiting for the tracker list button"
  );
  button.click();
  await listShown;
}

// Drills into the detail subview of a blocker, identified by its
// l10nKeys.general, from either the blocked or the allowed section.
async function openTrackerDetails(blocker, win = window) {
  let button = await TestUtils.waitForCondition(
    () =>
      win.document.querySelector(
        `#trustpanel-blockerView .trustpanel-blocker-section:not([hidden]) [data-l10n-id="trustpanel-list-label-${blocker}"]`
      ),
    `Waiting for the ${blocker} button`
  );

  let detailsShown = BrowserTestUtils.waitForEvent(
    win.document.getElementById("trustpanel-blockerDetailsView"),
    "ViewShown"
  );
  // Click without coordinates: inserting the buttons resizes the panel, which
  // can move the button out from under a synthesized mouse position.
  button.click();
  await detailsShown;
}
