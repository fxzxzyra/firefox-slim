/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
});

export var DownloadsTaskbar = new (class {
  #summary = null;
  #taskbarProgress = null;
  #window = null;

  #onWindowUnload = () => {
    this.#window = null;
    let browserWindow = lazy.BrowserWindowTracker.getTopWindow();
    if (browserWindow) {
      this.#attachIndicator(browserWindow);
    } else {
      this.#taskbarProgress = null;
    }
  };

  async registerIndicator(aWindow) {
    if (!this.#taskbarProgress) {
      const contract = "@mozilla.org/widget/taskbarprogress/gtk;1";
      if (!(contract in Cc)) {
        return;
      }
      this.#taskbarProgress = Cc[contract].getService(Ci.nsIGtkTaskbarProgress);
      this.#attachIndicator(aWindow);
    }

    if (!this.#summary) {
      try {
        let summary = await lazy.Downloads.getSummary(lazy.Downloads.ALL);
        if (!this.#summary && this.#taskbarProgress) {
          this.#summary = summary;
          await summary.addView(this);
        }
      } catch (e) {
        console.error(e);
      }
    }
  }

  #attachIndicator(aWindow) {
    this.#window = aWindow;
    this.#taskbarProgress.setPrimaryWindow(aWindow);
    if (this.#summary) {
      this.onSummaryChanged();
    }
    aWindow.addEventListener("unload", this.#onWindowUnload, { once: true });
  }

  resetBetweenTests() {
    this.#summary?.removeView(this);
    this.#summary = null;
    this.#window?.removeEventListener("unload", this.#onWindowUnload);
    this.#window = null;
    this.#taskbarProgress = null;
  }

  onSummaryChanged() {
    if (!this.#taskbarProgress) {
      return;
    }
    if (this.#summary.allHaveStopped || this.#summary.progressTotalBytes == 0) {
      this.#taskbarProgress.setProgressState(
        Ci.nsITaskbarProgress.STATE_NO_PROGRESS,
        0,
        0
      );
    } else if (this.#summary.allUnknownSize) {
      this.#taskbarProgress.setProgressState(
        Ci.nsITaskbarProgress.STATE_INDETERMINATE,
        0,
        0
      );
    } else {
      let currentBytes = Math.min(
        this.#summary.progressTotalBytes,
        this.#summary.progressCurrentBytes
      );
      this.#taskbarProgress.setProgressState(
        Ci.nsITaskbarProgress.STATE_NORMAL,
        currentBytes,
        this.#summary.progressTotalBytes
      );
    }
  }
})();
