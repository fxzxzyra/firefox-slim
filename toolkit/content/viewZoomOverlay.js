/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Document Zoom Management Code
 *
 * To use this, you'll need to have a global gBrowser variable
 * or use the methods that accept a browser to be modified.
 */

var ZoomManager = {
  set useFullZoom(aVal) {
    Services.prefs.setBoolPref("browser.zoom.full", aVal);
  },

  get zoom() {
    return this.getZoomForBrowser(gBrowser);
  },

  useFullZoomForBrowser(aBrowser) {
    return this.useFullZoom || aBrowser.isSyntheticDocument;
  },

  getZoomForBrowser(aBrowser) {
    let zoom = this.useFullZoomForBrowser(aBrowser)
      ? aBrowser.fullZoom
      : aBrowser.textZoom;
    // Round to remove any floating-point error.
    return Number(zoom ? zoom.toFixed(2) : 1);
  },

  set zoom(aVal) {
    this.setZoomForBrowser(gBrowser, aVal);
  },

  setZoomForBrowser(aBrowser, aVal) {
    if (aVal < this.MIN || aVal > this.MAX) {
      throw Components.Exception("", Cr.NS_ERROR_INVALID_ARG);
    }

    if (this.useFullZoomForBrowser(aBrowser)) {
      aBrowser.textZoom = 1;
      aBrowser.fullZoom = aVal;
    } else {
      aBrowser.textZoom = aVal;
      aBrowser.fullZoom = 1;
    }
  },

  get zoomValues() {
    const { MIN, MAX } = this;
    return this._zoomValues.filter(value => value >= MIN && value <= MAX);
  },

  enlargeForBrowser(aBrowser) {
    this._stepZoom(aBrowser, 1);
  },

  reduceForBrowser(aBrowser) {
    this._stepZoom(aBrowser, -1);
  },

  _stepZoom(aBrowser, direction) {
    const values = this.zoomValues;
    const zoom = this.getZoomForBrowser(aBrowser);
    // Start at the closest preset, preferring the larger one on ties.
    let index = values.findIndex(value => value >= zoom);
    if (index == -1) {
      index = values.length - 1;
    } else if (index > 0 && zoom - values[index - 1] < values[index] - zoom) {
      index--;
    }

    const next = values[index + direction];
    if (next !== undefined) {
      this.setZoomForBrowser(aBrowser, next);
    }
  },

  toggleZoom() {
    const zoomLevel = this.zoom;
    this.useFullZoom = !this.useFullZoom;
    this.zoom = zoomLevel;
  },
};

XPCOMUtils.defineLazyPreferenceGetter(
  ZoomManager,
  "MIN",
  "zoom.minPercent",
  20,
  null,
  v => v / 100
);
XPCOMUtils.defineLazyPreferenceGetter(
  ZoomManager,
  "MAX",
  "zoom.maxPercent",
  500,
  null,
  v => v / 100
);

XPCOMUtils.defineLazyPreferenceGetter(
  ZoomManager,
  "_zoomValues",
  "toolkit.zoomManager.zoomValues",
  ".3,.5,.67,.8,.9,1,1.1,1.2,1.33,1.5,1.7,2,2.4,3,4,5",
  null,
  values => values.split(",").map(parseFloat).sort((a, b) => a - b)
);

XPCOMUtils.defineLazyPreferenceGetter(
  ZoomManager,
  "useFullZoom",
  "browser.zoom.full"
);
