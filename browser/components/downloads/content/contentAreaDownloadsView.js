/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/* import-globals-from allDownloadsView.js */

const { PrivateBrowsingUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PrivateBrowsingUtils.sys.mjs"
);

var ContentAreaDownloadsView = {
  ownerVisible: !window.frameElement,

  setOwnerVisible(visible) {
    this.ownerVisible = visible;
    this.updateAttentionSuppression();
  },

  updateAttentionSuppression() {
    const indicator = DownloadsCommon.getIndicatorData(window);
    const flag = DownloadsCommon.SUPPRESS_CONTENT_AREA_DOWNLOADS_OPEN;
    if (this.ownerVisible && document.visibilityState === "visible") {
      indicator.attentionSuppressed |= flag;
    } else {
      indicator.attentionSuppressed &= ~flag;
    }
  },
  init() {
    let box = document.getElementById("downloadsListBox");
    document
      .getElementById("downloadsSearch")
      .addEventListener("MozInputSearch:search", event => {
        box._placesView.searchTerm = event.detail.query;
      });
    let suppressionFlag = DownloadsCommon.SUPPRESS_CONTENT_AREA_DOWNLOADS_OPEN;
    box.addEventListener(
      "InitialDownloadsLoaded",
      () => {
        // Set focus to Downloads list once it is created
        // And prevent it from showing the focus ring around the richlistbox (Bug 1702694)
        if (this.ownerVisible && document.visibilityState === "visible") {
          box.focus({ focusVisible: false });
        }
        this.updateAttentionSuppression();
      },
      { once: true }
    );
    new DownloadsPlacesView(
      box,
      !PrivateBrowsingUtils.isContentWindowPrivate(window),
      suppressionFlag
    );
    document.addEventListener("visibilitychange", () => {
      this.updateAttentionSuppression();
    });
  },
};

window.onload = function () {
  ContentAreaDownloadsView.init();
};
