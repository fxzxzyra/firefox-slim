/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

/* import-globals-from allDownloadsView.js */

const { PrivateBrowsingUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PrivateBrowsingUtils.sys.mjs"
);

const viewId = Symbol();

var ContentAreaDownloadsView = {
  ownerVisible: !window.frameElement,

  setOwnerVisible(visible) {
    this.ownerVisible = visible;
    this.updateAttentionSuppression();
  },

  updateAttentionSuppression() {
    const indicator = DownloadsCommon.getIndicatorData(window);
    indicator.setDownloadsViewVisible(
      viewId,
      this.ownerVisible && document.visibilityState === "visible"
    );
  },

  init() {
    let box = document.getElementById("downloadsListBox");
    document
      .getElementById("downloadsSearch")
      .addEventListener("MozInputSearch:search", event => {
        box._placesView.searchTerm = event.detail.query;
      });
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
      !PrivateBrowsingUtils.isContentWindowPrivate(window)
    );
    window.addEventListener("unload", () => this.setOwnerVisible(false), {
      once: true,
    });
    document.addEventListener("visibilitychange", () => {
      this.updateAttentionSuppression();
    });
  },
};

window.onload = function () {
  ContentAreaDownloadsView.init();
};
