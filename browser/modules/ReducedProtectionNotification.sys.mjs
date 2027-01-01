/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  EveryWindow: "resource:///modules/EveryWindow.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

const NOTIFICATION_VALUE = "reduced-protection-reload";

const PREF = "privacy.reducePageProtection.infobar.enabled.pbmode";

function webHost(uri) {
  return uri?.schemeIs("https") || uri?.schemeIs("http") ? uri.host : null;
}

export const ReducedProtectionNotification = {
  _initialized: false,
  _prefObserved: false,
  // A reload can redirect. Only offer to reduce protection on the original host.
  _pendingNotification: new WeakMap(),
  // Per tab we only want to show the infobar at maximum once per host to not annoy users.
  // Keep track of hosts, where this infobar already appeared per tab.
  _shownHosts: new WeakMap(),

  observePref() {
    if (this._prefObserved) {
      return;
    }
    this._prefObserved = true;
    Services.prefs.addObserver(PREF, () => {
      if (Services.prefs.getBoolPref(PREF, false)) {
        this.init();
      } else {
        this.uninit();
      }
    });
    if (Services.prefs.getBoolPref(PREF, false)) {
      this.init();
    }
  },

  init() {
    if (this._initialized) {
      return;
    }
    lazy.EveryWindow.registerCallback(
      "reduced-protection-notification",
      win => {
        if (
          lazy.PrivateBrowsingUtils.isWindowPrivate(win) &&
          !lazy.PrivateBrowsingUtils.permanentPrivateBrowsing
        ) {
          win.gBrowser?.addTabsProgressListener(this);
        }
      },
      win => win.gBrowser?.removeTabsProgressListener(this)
    );
    this._initialized = true;
  },

  uninit() {
    if (!this._initialized) {
      return;
    }
    lazy.EveryWindow.unregisterCallback("reduced-protection-notification");
    this._initialized = false;
    this._pendingNotification = new WeakMap();
    this._shownHosts = new WeakMap();
  },

  markUserReload(aBrowser) {
    this._pendingNotification.delete(aBrowser);
    if (
      !this._initialized ||
      lazy.PrivateBrowsingUtils.permanentPrivateBrowsing ||
      !lazy.PrivateBrowsingUtils.isBrowserPrivate(aBrowser) ||
      !(
        aBrowser.getContentBlockingEvents() &
        Ci.nsIWebProgressListener.STATE_BLOCKED_TRACKING_CONTENT
      )
    ) {
      return;
    }

    const host = webHost(aBrowser.currentURI);
    if (host && !this._shownHosts.get(aBrowser)?.has(host)) {
      this._pendingNotification.set(aBrowser, host);
    }
  },

  onLocationChange(aBrowser, aWebProgress, aRequest, aLocation, aFlags) {
    if (
      !aWebProgress.isTopLevel ||
      aFlags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT
    ) {
      return;
    }

    const host = this._pendingNotification.get(aBrowser);
    if (!host) {
      return;
    }
    this._pendingNotification.delete(aBrowser);
    if (
      aFlags & Ci.nsIWebProgressListener.LOCATION_CHANGE_RELOAD &&
      !(aFlags & Ci.nsIWebProgressListener.LOCATION_CHANGE_ERROR_PAGE) &&
      host == webHost(aLocation)
    ) {
      this.showNotification(aBrowser, host).catch(e => console.error(e));
    }
  },

  async showNotification(aBrowser, host) {
    const tabbrowser = aBrowser.getTabBrowser();
    if (!tabbrowser || webHost(aBrowser.currentURI) != host) {
      return;
    }

    const notificationBox = tabbrowser.getNotificationBox(aBrowser);
    if (notificationBox.getNotificationWithValue(NOTIFICATION_VALUE)) {
      return;
    }

    await notificationBox.appendNotification(
      NOTIFICATION_VALUE,
      {
        label: { "l10n-id": "reduced-protection-infobar-message" },
        priority: notificationBox.PRIORITY_INFO_LOW,
      },
      [
        {
          "l10n-id": "reduced-protection-infobar-never-show-button",
          callback: () => {
            Glean.privacyReducedPageProtection.disableClicked.add(1);
            Services.prefs.setBoolPref(PREF, false);
          },
        },
        {
          "l10n-id": "reduced-protection-infobar-reload-button",
          callback: () => {
            Glean.privacyReducedPageProtection.reloadClicked.add(1);
            const bc = aBrowser.browsingContext;
            const scopedPrefs = bc.scopedPrefs;
            if (scopedPrefs) {
              for (const pref of [
                Ci.nsIScopedPrefs.PRIVACY_TRACKINGPROTECTION_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_CRYPTOMINING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_FINGERPRINTING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_SOCIALTRACKING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_EMAILTRACKING_ENABLED,
                Ci.nsIScopedPrefs.PRIVACY_TRACKINGPROTECTION_CONTENT_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_CONTENT_CRYPTOMINING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_CONTENT_FINGERPRINTING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_CONTENT_SOCIALTRACKING_ENABLED,
                Ci.nsIScopedPrefs
                  .PRIVACY_TRACKINGPROTECTION_CONTENT_EMAILTRACKING_ENABLED,
              ]) {
                scopedPrefs.setBoolPrefScoped(pref, bc, false);
              }
            }
            aBrowser.reload();
          },
        },
      ]
    );

    Glean.privacyReducedPageProtection.bannerShown.add(1);

    if (!this._shownHosts.has(aBrowser)) {
      this._shownHosts.set(aBrowser, new Set());
    }
    this._shownHosts.get(aBrowser).add(host);
  },
};
