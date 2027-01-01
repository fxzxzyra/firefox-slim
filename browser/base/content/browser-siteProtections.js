/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

ChromeUtils.defineESModuleGetters(this, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
});

MozXULElement.insertFTLIfNeeded("browser/siteProtections.ftl");

/**
 * Represents a protection category shown in the protections UI. For the most
 * common categories we can directly instantiate this category. Some protections
 * categories inherit from this class and overwrite some of its members.
 */
class ProtectionCategory {
  /**
   * Creates a protection category.
   *
   * @param {string} clickMetric - Glean event for opening the category.
   * @param {object} flags - Flags for this category to look for in the content
   * blocking event and content blocking log.
   * @param {number} [flags.load] - Load flag for this protection category. If
   * omitted, we will never match a isAllowing check for this category.
   * @param {number} [flags.block] - Block flag for this protection category. If
   * omitted, we will never match a isBlocking check for this category.
   * @param {number} [flags.allow] - Allow flag for this protection category.
   * This flag is set if we explicitly allow normally blocked tracking content.
   * The webcompat extension can do this if it needs to unblock content on user
   * opt-in.
   */
  constructor(
    clickMetric,
    {
      load,
      block,
      allow = Ci.nsIWebProgressListener.STATE_ALLOWED_TRACKING_CONTENT,
    }
  ) {
    this.clickMetric = clickMetric;

    this._flags = { load, block, allow };
  }

  recordClick() {
    Glean.securityUiProtectionspopup[this.clickMetric].record();
  }

  /**
   * The title of the category's subview. Child classes whose title depends on
   * more than the blocking state may override this.
   *
   * @param {boolean} blocking - Whether the category is blocking.
   * @returns {string} - The l10n id of the title.
   */
  subViewTitleL10nId(blocking) {
    return this.l10nKeys.title[blocking ? "blocking" : "not-blocking"];
  }

  createListItems(logs) {
    const fragment = document.createDocumentFragment();
    for (const [origin, { actions, count }] of this._groupLogsByOrigin(logs)) {
      fragment.appendChild(this._createListItem(origin, actions, count));
    }
    return fragment;
  }

  /**
   * Group the origins listed across content-blocking logs, so that a tracker
   * blocked on several pages of the same site is listed once, with a count of
   * the pages it appeared on.
   *
   * @param {object[]} logs - Content-blocking logs for the visited pages of a single site, oldest-visited page first.
   * @returns {Map} Maps each origin to its combined actions and the number of logs it was listed in.
   */
  _groupLogsByOrigin(logs) {
    let grouped = new Map();
    for (let log of logs) {
      for (let [origin, actions] of Object.entries(log)) {
        if (!this._isListed(actions)) {
          continue;
        }
        let entry = grouped.get(origin);
        if (entry) {
          entry.actions.push(...actions);
          entry.count++;
        } else {
          grouped.set(origin, { actions: [...actions], count: 1 });
        }
      }
    }
    return grouped;
  }

  /**
   * Return the number items blocked by this blocker.
   *
   * @param {object[]} logs - Content-blocking logs to count items from,
   * oldest first.
   * @returns {Integer} count - The number of items blocked.
   */
  getBlockerCount(logs) {
    let count = 0;
    for (let log of logs) {
      for (let actions of Object.values(log)) {
        if (this._isListed(actions)) {
          count++;
        }
      }
    }
    return count;
  }

  /**
   * Whether an origin's actions from the content-blocking log should be listed
   * by this blocker.
   *
   * @param {Array} actions - Array of [state, blocked] pairs for one origin.
   * @returns {boolean}
   */
  _isListed(actions) {
    return actions.some(([state]) => this.isDetected(state));
  }

  /**
   * Create a DOM item representing a tracker.
   *
   * @param {string} origin - Origin of the tracker.
   * @param {Array} actions - Array of actions from the content blocking log
   * associated with the tracking origin. Must be listed by this blocker, as
   * determined by `_isListed`.
   * @param {number} [count] - Number of pages the tracker was blocked on.
   * @returns {HTMLDivElement} Generated item.
   */
  _createListItem(origin, actions, count = 1) {
    const isAllowed = actions.some(([state]) => this.isAllowing(state));

    // Create an item to hold the origin label and shim allow indicator. Using
    // an html element here, so we can use CSS flex, which handles the label
    // overflow in combination with the icon correctly.
    let listItem = document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "div"
    );
    listItem.className = "trustpanel-list-item";
    listItem.classList.toggle("allowed", isAllowed);

    let label = document.createXULElement("label");
    // Repeat the host in the tooltip in case it's too long
    // and overflows in our panel.
    label.tooltipText = origin;
    label.value = origin;
    label.className = "trustpanel-list-host-label";
    label.setAttribute("crop", "end");
    listItem.append(label);

    if (count > 1) {
      listItem.classList.add("trustpanel-list-item-with-count");
      listItem.append(this._getCountLabel(count));
    }

    // Determine whether we should show a shim-allow indicator for this item.
    if (actions.some(([flag]) => flag == this._flags.allow)) {
      listItem.append(this._getShimAllowIndicator());
    }
    return listItem;
  }

  /**
   * Create a label showing how many pages of the site a tracker was blocked on.
   *
   * @param {number} count - Number of pages the tracker was blocked on.
   * @returns {XULElement} - Created element.
   */
  _getCountLabel(count) {
    let label = document.createXULElement("label");
    label.className = "trustpanel-list-count-label";
    document.l10n.setAttributes(label, "content-blocking-tracker-count", {
      count,
    });
    return label;
  }

  /**
   * Create an indicator icon for marking origins that have been allowed by a
   * shim script.
   *
   * @returns {HTMLImageElement} - Created element.
   */
  _getShimAllowIndicator() {
    let allowIndicator = document.createXULElement("image");
    document.l10n.setAttributes(
      allowIndicator,
      "protections-panel-shim-allowed-indicator"
    );
    allowIndicator.classList.add("trustpanel-list-host-shim-allow-indicator");
    return allowIndicator;
  }

  /**
   * @param {number} state - Content blocking event flags.
   * @returns {boolean} - Whether the protection has blocked a tracker.
   */
  isBlocking(state) {
    return (state & this._flags.block) != 0;
  }

  /**
   * @param {number} state - Content blocking event flags.
   * @returns {boolean} - Whether the protection has allowed a tracker.
   */
  isAllowing(state) {
    return (state & this._flags.load) != 0;
  }

  /**
   * @param {number} state - Content blocking event flags.
   * @returns {boolean} - Whether the protection has detected (blocked or
   * allowed) a tracker.
   */
  isDetected(state) {
    return this.isBlocking(state) || this.isAllowing(state);
  }
}

let Fingerprinting =
  new (class FingerprintingProtection extends ProtectionCategory {
    iconSrc = "chrome://browser/skin/fingerprint.svg";
    l10nKeys = {
      content: "fingerprinters",
      general: "fingerprinter",
      title: {
        blocking: "protections-blocking-fingerprinters",
        "not-blocking": "protections-not-blocking-fingerprinters",
      },
    };

    constructor() {
      super("clickFingerprinters", {
        load: Ci.nsIWebProgressListener.STATE_LOADED_FINGERPRINTING_CONTENT,
        block: Ci.nsIWebProgressListener.STATE_BLOCKED_FINGERPRINTING_CONTENT,
        allow: Ci.nsIWebProgressListener.STATE_ALLOWED_FINGERPRINTING_CONTENT,
      });

      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "enabledFPPGlobally",
        "privacy.fingerprintingProtection",
        false
      );
      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "enabledFPPInPrivateWindows",
        "privacy.fingerprintingProtection.pbmode",
        false
      );
    }

    get fingerprintingProtectionEnabled() {
      return (
        this.enabledFPPGlobally ||
        (PrivateBrowsingUtils.isWindowPrivate(window) &&
          this.enabledFPPInPrivateWindows)
      );
    }

    isBlocking(state) {
      return (
        super.isBlocking(state) ||
        (this.fingerprintingProtectionEnabled &&
          (state &
            Ci.nsIWebProgressListener
              .STATE_BLOCKED_SUSPICIOUS_FINGERPRINTING) !=
            0)
      );
    }
    // TODO (Bug 1864914): Consider showing suspicious fingerprinting as allowed
    // when the fingerprinting protection is disabled.
  })();

let Cryptomining = new ProtectionCategory("clickCryptominers", {
  load: Ci.nsIWebProgressListener.STATE_LOADED_CRYPTOMINING_CONTENT,
  block: Ci.nsIWebProgressListener.STATE_BLOCKED_CRYPTOMINING_CONTENT,
});

Cryptomining.iconSrc = "chrome://browser/skin/controlcenter/cryptominers.svg";
Cryptomining.l10nKeys = {
  content: "cryptominers",
  general: "cryptominer",
  title: {
    blocking: "protections-blocking-cryptominers",
    "not-blocking": "protections-not-blocking-cryptominers",
  },
};

let TrackingProtection =
  new (class TrackingProtection extends ProtectionCategory {
    iconSrc = "chrome://browser/skin/canvas.svg";
    l10nKeys = {
      content: "tracking-content",
      general: "tracking-content",
      title: {
        blocking: "protections-blocking-tracking-content",
        "not-blocking": "protections-not-blocking-tracking-content",
      },
    };

    constructor() {
      super("clickTrackers", {
        load:
          Ci.nsIWebProgressListener.STATE_LOADED_LEVEL_1_TRACKING_CONTENT |
          Ci.nsIWebProgressListener.STATE_LOADED_LEVEL_2_TRACKING_CONTENT,
        block:
          Ci.nsIWebProgressListener.STATE_BLOCKED_TRACKING_CONTENT |
          Ci.nsIWebProgressListener.STATE_BLOCKED_EMAILTRACKING_CONTENT,
      });

      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "trackingTable",
        "urlclassifier.trackingTable",
        ""
      );
      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "annotationsLevel2Enabled",
        "privacy.annotate_channels.strict_list.enabled",
        false
      );
    }

    get trackingProtectionLevel2Enabled() {
      const CONTENT_TABLE = "content-track-digest256";
      return this.trackingTable.includes(CONTENT_TABLE);
    }

    _isListed(actions) {
      if (!super._isListed(actions)) {
        return false;
      }

      // Because we might use different lists for annotation vs. blocking, we
      // need to make sure that this is a tracker that we would actually have blocked
      // before showing it to the user.
      return !(
        this.annotationsLevel2Enabled &&
        !this.trackingProtectionLevel2Enabled &&
        actions.some(
          ([state]) =>
            (state &
              Ci.nsIWebProgressListener
                .STATE_LOADED_LEVEL_2_TRACKING_CONTENT) !=
            0
        )
      );
    }
  })();

let ThirdPartyCookies =
  new (class ThirdPartyCookies extends ProtectionCategory {
    iconSrc = "chrome://browser/skin/controlcenter/3rdpartycookies.svg";
    l10nKeys = {
      content: "cross-site-tracking-cookies",
      general: "tracking-cookies",
      title: {
        blocking: "protections-blocking-cookies-third-party",
        "not-blocking": "protections-not-blocking-cookies-third-party",
      },
    };

    constructor() {
      super("clickCookies", {
        // ThirdPartyCookies implements custom flag processing.
        allow: null,
        load: null,
        block: null,
      });

      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "behaviorPref",
        "network.cookie.cookieBehavior",
        Ci.nsICookieService.BEHAVIOR_ACCEPT
      );
    }

    isBlocking(state) {
      return (
        (state & Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_TRACKER) !=
          0 ||
        (state &
          Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_SOCIALTRACKER) !=
          0 ||
        (state & Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_ALL) != 0 ||
        (state &
          Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_BY_PERMISSION) !=
          0 ||
        (state & Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_FOREIGN) !=
          0 ||
        (state & Ci.nsIWebProgressListener.STATE_COOKIES_PARTITIONED_TRACKER) !=
          0
      );
    }

    isDetected(state) {
      if (this.isBlocking(state)) {
        return true;
      }

      if (
        [
          Ci.nsICookieService.BEHAVIOR_PARTITION_FOREIGN,
          Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER,
          Ci.nsICookieService.BEHAVIOR_ACCEPT,
        ].includes(this.behaviorPref)
      ) {
        return (
          (state & Ci.nsIWebProgressListener.STATE_COOKIES_LOADED_TRACKER) !=
            0 ||
          (SocialTracking.blockCookies &&
            (state &
              Ci.nsIWebProgressListener.STATE_COOKIES_LOADED_SOCIALTRACKER) !=
              0)
        );
      }

      // We don't have specific flags for the other cookie behaviors so just
      // fall back to STATE_COOKIES_LOADED.
      return (state & Ci.nsIWebProgressListener.STATE_COOKIES_LOADED) != 0;
    }

    *_cookieGroups(logs) {
      let names = this._categoryNames();
      for (let log of logs) {
        let categories = this._processContentBlockingLog(log);
        for (let name of names) {
          yield categories[name];
        }
      }
    }

    createListItems(logs) {
      let fragment = document.createDocumentFragment();

      // Group repeated origins but count each page where they appeared.
      let grouped = new Map();
      for (let group of this._cookieGroups(logs)) {
        for (let info of group) {
          let entry = grouped.get(info.origin);
          if (entry) {
            entry.count++;
          } else {
            grouped.set(info.origin, { info, count: 1 });
          }
        }
      }

      for (let { info, count } of grouped.values()) {
        fragment.appendChild(this._createCookieListItem(info, count));
      }
      return fragment;
    }

    getBlockerCount(logs) {
      let count = 0;
      for (let group of this._cookieGroups(logs)) {
        count += group.length;
      }
      return count;
    }

    _categoryNames() {
      let categoryNames = ["trackers"];
      switch (this.behaviorPref) {
        case Ci.nsICookieService.BEHAVIOR_REJECT:
          categoryNames.push("firstParty");
        // eslint-disable-next-line no-fallthrough
        case Ci.nsICookieService.BEHAVIOR_REJECT_FOREIGN:
          categoryNames.push("thirdParty");
      }
      return categoryNames;
    }

    /**
     * The title depends on which cookies the user chose to block, not only on
     * whether they are being blocked.
     *
     * @param {boolean} blocking - Whether the category is blocking.
     * @returns {?string} - The l10n id of the title, null for an unknown
     *   cookie behavior.
     */
    subViewTitleL10nId(blocking) {
      switch (this.behaviorPref) {
        case Ci.nsICookieService.BEHAVIOR_REJECT_FOREIGN:
          return blocking
            ? "protections-blocking-cookies-third-party"
            : "protections-not-blocking-cookies-third-party";
        case Ci.nsICookieService.BEHAVIOR_REJECT:
          return blocking
            ? "protections-blocking-cookies-all"
            : "protections-not-blocking-cookies-all";
        case Ci.nsICookieService.BEHAVIOR_LIMIT_FOREIGN:
          return "protections-blocking-cookies-unvisited";
        case Ci.nsICookieService.BEHAVIOR_REJECT_TRACKER:
        case Ci.nsICookieService.BEHAVIOR_PARTITION_FOREIGN:
          return blocking
            ? "protections-blocking-cookies-trackers"
            : "protections-not-blocking-cross-site-tracking-cookies";
        case Ci.nsICookieService.BEHAVIOR_ACCEPT:
          return "protections-not-blocking-cross-site-tracking-cookies";
      }
      console.error(
        `Error: Unknown cookieBehavior pref when updating subview: ${this.behaviorPref}`
      );
      return null;
    }

    _getExceptionState(origin) {
      let thirdPartyStorage = Services.perms.testPermissionFromPrincipal(
        gBrowser.contentPrincipal,
        "3rdPartyStorage^" + origin
      );

      if (thirdPartyStorage != Services.perms.UNKNOWN_ACTION) {
        return thirdPartyStorage;
      }

      let principal =
        Services.scriptSecurityManager.createContentPrincipalFromOrigin(origin);
      // Cookie exceptions get "inherited" from parent- to sub-domain, so we need to
      // make sure to include parent domains in the permission check for "cookie".
      return Services.perms.testPermissionFromPrincipal(principal, "cookie");
    }

    _clearException(origin) {
      for (let perm of Services.perms.getAllForPrincipal(
        gBrowser.contentPrincipal
      )) {
        if (perm.type == "3rdPartyStorage^" + origin) {
          Services.perms.removePermission(perm);
        }
      }

      // OAs don't matter here, so we can just use the hostname.
      let host = Services.io.newURI(origin).host;

      // Cookie exceptions get "inherited" from parent- to sub-domain, so we need to
      // clear any cookie permissions from parent domains as well.
      for (let perm of Services.perms.all) {
        if (
          perm.type == "cookie" &&
          Services.eTLD.hasRootDomain(host, perm.principal.host)
        ) {
          Services.perms.removePermission(perm);
        }
      }
    }

    // Transforms and filters cookie entries in the content blocking log
    // so that we can categorize and display them in the UI.
    _processContentBlockingLog(log) {
      let newLog = {
        firstParty: [],
        trackers: [],
        thirdParty: [],
      };

      let firstPartyDomain = null;
      try {
        firstPartyDomain = Services.eTLD.getBaseDomain(gBrowser.currentURI);
      } catch (e) {
        // There are nasty edge cases here where someone is trying to set a cookie
        // on a public suffix or an IP address. Just categorize those as third party...
        if (
          e.result != Cr.NS_ERROR_HOST_IS_IP_ADDRESS &&
          e.result != Cr.NS_ERROR_INSUFFICIENT_DOMAIN_LEVELS
        ) {
          throw e;
        }
      }

      for (let [origin, actions] of Object.entries(log)) {
        if (!origin.startsWith("http")) {
          continue;
        }

        let info = {
          origin,
          isAllowed: true,
        };
        let hasCookie = false;
        let isTracker = false;

        // Extract information from the states entries in the content blocking log.
        // Each state will contain a single state flag from nsIWebProgressListener.
        // Note that we are using the same helper functions that are applied to the
        // bit map passed to onSecurityChange (which contains multiple states), thus
        // not checking exact equality, just presence of bits.
        for (let [state, blocked] of actions) {
          if (this.isDetected(state)) {
            hasCookie = true;
          }
          if (TrackingProtection.isAllowing(state)) {
            isTracker = true;
          }
          // blocked tells us whether the resource was actually blocked
          // (which it may not be in case of an exception).
          if (this.isBlocking(state)) {
            info.isAllowed = !blocked;
          }
        }

        if (!hasCookie) {
          continue;
        }

        let isFirstParty = false;
        try {
          let uri = Services.io.newURI(origin);
          isFirstParty = Services.eTLD.getBaseDomain(uri) == firstPartyDomain;
        } catch (e) {
          if (
            e.result != Cr.NS_ERROR_HOST_IS_IP_ADDRESS &&
            e.result != Cr.NS_ERROR_INSUFFICIENT_DOMAIN_LEVELS
          ) {
            throw e;
          }
        }

        if (isFirstParty) {
          newLog.firstParty.push(info);
        } else if (isTracker) {
          newLog.trackers.push(info);
        } else {
          newLog.thirdParty.push(info);
        }
      }

      return newLog;
    }

    _createCookieListItem({ origin, isAllowed }, count = 1) {
      let listItem = document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "div"
      );
      listItem.className = "trustpanel-list-item";
      // Repeat the origin in the tooltip in case it's too long
      // and overflows in our panel.
      listItem.tooltipText = origin;

      let label = document.createXULElement("label");
      label.value = origin;
      label.className = "trustpanel-list-host-label";
      label.setAttribute("crop", "end");
      listItem.append(label);

      if (count > 1) {
        listItem.classList.add("trustpanel-list-item-with-count");
        listItem.append(this._getCountLabel(count));
      }

      let exceptionState = this._getExceptionState(origin);
      if (
        (isAllowed && exceptionState == Services.perms.ALLOW_ACTION) ||
        (!isAllowed && exceptionState == Services.perms.DENY_ACTION)
      ) {
        listItem.classList.add("trustpanel-list-item-with-state");

        let stateLabel = document.createXULElement("label");
        let l10nId;
        if (isAllowed) {
          l10nId = "content-blocking-cookies-view-allowed-label";
          listItem.classList.toggle("allowed", true);
        } else {
          l10nId = "content-blocking-cookies-view-blocked-label";
        }
        document.l10n.setAttributes(stateLabel, l10nId);

        let removeException = document.createXULElement("button");
        removeException.className = "permission-popup-permission-remove-button";
        document.l10n.setAttributes(
          removeException,
          "content-blocking-cookies-view-remove-button",
          { domain: origin }
        );
        removeException.appendChild(stateLabel);

        removeException.addEventListener(
          "click",
          () => {
            this._clearException(origin);
            removeException.remove();
            listItem.classList.toggle("allowed", !isAllowed);
          },
          { once: true }
        );
        listItem.append(removeException);
      }

      return listItem;
    }
  })();

let SocialTracking =
  new (class SocialTrackingProtection extends ProtectionCategory {
    iconSrc = "chrome://browser/skin/thumb-down.svg";
    l10nKeys = {
      content: "social-media-trackers",
      general: "social-tracking",
      title: {
        blocking: "protections-blocking-social-media-trackers",
        "not-blocking": "protections-not-blocking-social-media-trackers",
      },
    };

    constructor() {
      super("clickSocial", {
        load: Ci.nsIWebProgressListener.STATE_LOADED_SOCIALTRACKING_CONTENT,
        block:
          Ci.nsIWebProgressListener.STATE_BLOCKED_SOCIALTRACKING_CONTENT |
          Ci.nsIWebProgressListener.STATE_COOKIES_BLOCKED_SOCIALTRACKER,
      });

      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "blockCookies",
        "privacy.socialtracking.block_cookies.enabled",
        false
      );
      XPCOMUtils.defineLazyPreferenceGetter(
        this,
        "socialTrackingProtectionEnabled",
        "privacy.trackingprotection.socialtracking.enabled",
        false
      );
    }

    isAllowing(state) {
      if (this.socialTrackingProtectionEnabled) {
        return super.isAllowing(state);
      }

      return (
        (state &
          Ci.nsIWebProgressListener.STATE_COOKIES_LOADED_SOCIALTRACKER) !=
        0
      );
    }
  })();

var gProtectionsHandler = {
  blockers: {
    SocialTracking,
    ThirdPartyCookies,
    TrackingProtection,
    Fingerprinting,
    Cryptomining,
  },

  shieldHistogramAdd(value) {
    if (PrivateBrowsingUtils.isWindowPrivate(window)) {
      return;
    }
    Glean.contentblocking.trackingProtectionShield.accumulateSingleSample(
      value
    );
  },

  onLocationChange(_window, _uri, _webProgress, flags, isSimulated) {
    if (flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT) {
      return;
    }
    this.hadShieldState = false;

    if (
      isSimulated ||
      !ContentBlockingAllowList.canHandle(gBrowser.selectedBrowser)
    ) {
      return;
    }

    // Add to telemetry per page load as a baseline measurement.
    Glean.contentblocking.fingerprintersBlockedCount.pageLoad.add(1);
    Glean.contentblocking.cryptominersBlockedCount.pageLoad.add(1);
    this.shieldHistogramAdd(0);
  },

  onContentBlockingEvent(event, isSimulated, previousState) {
    const browser = gBrowser.selectedBrowser;
    if (!ContentBlockingAllowList.canHandle(browser)) {
      return;
    }
    if (!this.hadShieldState) {
      const hasException = ContentBlockingAllowList.includes(browser);
      if (
        hasException ||
        Object.values(this.blockers).some(blocker => blocker.isBlocking(event))
      ) {
        if (!isSimulated) {
          this.shieldHistogramAdd(hasException ? 1 : 2);
        }
        this.hadShieldState = true;
      }
    }
    if (isSimulated) {
      return;
    }

    // We report up to one instance of fingerprinting and cryptomining
    // blocking and/or allowing per page load.
    function recordCategory(blocker, counts) {
      if (blocker.isBlocking(event) && !blocker.isBlocking(previousState)) {
        counts.blocked.add(1);
      } else if (
        blocker.isAllowing(event) &&
        !blocker.isAllowing(previousState)
      ) {
        counts.allowed.add(1);
      }
    }

    recordCategory(
      Fingerprinting,
      Glean.contentblocking.fingerprintersBlockedCount
    );
    recordCategory(
      Cryptomining,
      Glean.contentblocking.cryptominersBlockedCount
    );
  },
};
