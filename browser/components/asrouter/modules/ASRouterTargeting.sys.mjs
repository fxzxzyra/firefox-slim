/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

// We use importESModule here instead of static import so that
// the Karma test environment won't choke on this module. This
// is because the Karma test environment already stubs out
// XPCOMUtils, AppConstants, NewTabUtils and ShellService, and
// overrides importESModule to be a no-op (which can't be done
// for a static import statement).

// eslint-disable-next-line mozilla/use-static-import
const { XPCOMUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/XPCOMUtils.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import
const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import
const { NewTabUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/NewTabUtils.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import
const { ShellService } = ChromeUtils.importESModule(
  "moz-src:///browser/components/shell/ShellService.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import
const { ClientID } = ChromeUtils.importESModule(
  "resource://gre/modules/ClientID.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import
const { PlacesUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesUtils.sys.mjs"
);

// eslint-disable-next-line mozilla/use-static-import

const lazy = {};

ChromeUtils.defineLazyGetter(lazy, "log", () => {
  const { Logger } = ChromeUtils.importESModule(
    "resource://messaging-system/lib/Logger.sys.mjs"
  );
  return new Logger("ASRouterTargeting");
});

const PUSH_SERVICE_SYS_MJS = "moz-src:///dom/push/PushService.sys.mjs";
const WEB_PUSH_SUBSCRIPTION_COUNT_PREF =
  "messaging-system.activeWebPushSubscriptionCount";

ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",

  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  AppProvidedConfigEngine:
    "moz-src:///toolkit/components/search/ConfigSearchEngine.sys.mjs",

  AttributionCode:
    "moz-src:///browser/components/attribution/AttributionCode.sys.mjs",

  BackupService: "moz-src:///browser/components/backup/BackupService.sys.mjs",

  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  ClientEnvironmentBase:
    "resource://gre/modules/components-utils/ClientEnvironment.sys.mjs",
  CustomizableUI:
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  ExperimentAPI: "resource://nimbus/ExperimentAPI.sys.mjs",
  ExtensionUtils: "resource://gre/modules/ExtensionUtils.sys.mjs",

  FormHistory: "resource://gre/modules/FormHistory.sys.mjs",
  HomePage: "resource:///modules/HomePage.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  ProfileAge: "resource://gre/modules/ProfileAge.sys.mjs",
  PushService: PUSH_SERVICE_SYS_MJS,
  Region: "resource://gre/modules/Region.sys.mjs",
  ReinstallCheck: "moz-src:///browser/components/ReinstallCheck.sys.mjs",
  ResetProfile: "resource://gre/modules/ResetProfile.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  // eslint-disable-next-line mozilla/no-browser-refs-in-toolkit
  SelectableProfileService:
    "resource:///modules/profiles/SelectableProfileService.sys.mjs",
  SessionStartup:
    "moz-src:///browser/components/sessionstore/SessionStartup.sys.mjs",
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
  TargetingContext: "resource://messaging-system/targeting/Targeting.sys.mjs",
  TabNotes: "moz-src:///browser/components/tabnotes/TabNotes.sys.mjs",

  TelemetryEnvironment: "resource://gre/modules/TelemetryEnvironment.sys.mjs",
  TelemetrySession: "resource://gre/modules/TelemetrySession.sys.mjs",
});

ChromeUtils.defineLazyGetter(
  lazy,
  "searchFormHistoryFieldname",
  () =>
    ChromeUtils.importESModule(
      "moz-src:///toolkit/components/search/SearchSuggestionController.sys.mjs"
    ).DEFAULT_FORM_HISTORY_PARAM
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "devtoolsSelfXSSCount",
  "devtools.selfxss.count",
  0
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "isXPIInstallEnabled",
  "xpinstall.enabled",
  true
);
XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "hasMigratedBookmarks",
  "browser.migrate.interactions.bookmarks",
  false
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "hasMigratedHistory",
  "browser.migrate.interactions.history",
  false
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "totalSearches",
  "browser.search.totalSearches",
  0
);

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "profilesCreated",
  "browser.profiles.created",
  false
);

XPCOMUtils.defineLazyServiceGetters(lazy, {
  BrowserHandler: ["@mozilla.org/browser/clh;1", Ci.nsIBrowserHandler],

  ScreenManager: ["@mozilla.org/gfx/screenmanager;1", Ci.nsIScreenManager],
  TrackingDBService: [
    "@mozilla.org/tracking-db-service;1",
    Ci.nsITrackingDBService,
  ],
});

const { activityStreamProvider: asProvider } = NewTabUtils;

const FRECENT_SITES_UPDATE_INTERVAL = 6 * 60 * 60 * 1000; // Six hours
const FRECENT_SITES_IGNORE_BLOCKED = false;
const FRECENT_SITES_NUM_ITEMS = 25;
// 2 visits, 30 days ago.
const FRECENT_SITES_MIN_FRECENCY = PlacesUtils.history.pageFrecencyThreshold(
  30,
  2,
  false
);

const CACHE_EXPIRATION = 5 * 60 * 1000;
const jexlEvaluationCache = new Map();

/**
 * CachedTargetingGetter
 *
 * @param property {string} Name of the method
 * @param options {any=} Options passed to the method
 * @param updateInterval {number?} Update interval for query. Defaults to FRECENT_SITES_UPDATE_INTERVAL
 */
export function CachedTargetingGetter(
  property,
  options = null,
  updateInterval = FRECENT_SITES_UPDATE_INTERVAL,
  getter = asProvider
) {
  return {
    _lastUpdated: 0,
    _value: null,
    // For testing
    expire() {
      this._lastUpdated = 0;
      this._value = null;
    },
    async get() {
      const now = Date.now();
      if (now - this._lastUpdated >= updateInterval) {
        this._value = await getter[property](options);
        this._lastUpdated = now;
      }
      return this._value;
    },
  };
}

export const QueryCache = {
  expireAll() {
    Object.keys(this.queries).forEach(query => {
      this.queries[query].expire();
    });
    Object.keys(this.getters).forEach(key => {
      this.getters[key].expire();
    });
  },
  queries: {
    TopFrecentSites: new CachedTargetingGetter("getTopFrecentSites", {
      ignoreBlocked: FRECENT_SITES_IGNORE_BLOCKED,
      numItems: FRECENT_SITES_NUM_ITEMS,
      topsiteFrecency: FRECENT_SITES_MIN_FRECENCY,
      onePerDomain: true,
      includeFavicon: false,
    }),
    TotalBookmarksCount: new CachedTargetingGetter("getTotalBookmarksCount"),

    RecentBookmarks: new CachedTargetingGetter("getRecentBookmarks"),
    UserMonthlyActivity: new CachedTargetingGetter("getUserMonthlyActivity"),
  },
  getters: {
    isDefaultBrowser: new CachedTargetingGetter(
      "isDefaultBrowserAsync",
      null,
      FRECENT_SITES_UPDATE_INTERVAL,
      ShellService
    ),

    currentThemes: new CachedTargetingGetter(
      "getAddonsByTypes",
      ["theme"],
      FRECENT_SITES_UPDATE_INTERVAL,
      lazy.AddonManager // eslint-disable-line mozilla/valid-lazy
    ),

    profileGroupId: new CachedTargetingGetter(
      "getCachedProfileGroupID",
      null,
      FRECENT_SITES_UPDATE_INTERVAL,
      ClientID
    ),
    profileGroupProfileCount: new CachedTargetingGetter(
      "getProfileGroupProfileCount",
      null,
      FRECENT_SITES_UPDATE_INTERVAL,
      {
        getProfileGroupProfileCount() {
          if (
            !Services.prefs.getBoolPref("browser.profiles.enabled", false) ||
            !Services.prefs.getBoolPref("browser.profiles.created", false)
          ) {
            return 0;
          }

          return lazy.SelectableProfileService.getProfileCount();
        },
      }
    ),
    backupsInfo: new CachedTargetingGetter(
      "findBackupsInWellKnownLocations",
      null,
      FRECENT_SITES_UPDATE_INTERVAL,
      {
        async findBackupsInWellKnownLocations() {
          let bs;
          try {
            bs = lazy.BackupService.get();
          } catch {
            bs = lazy.BackupService.init();
          }
          return bs.findBackupsInWellKnownLocations({
            source: "onboarding",
          });
        },
      }
    ),

    crashData: new CachedTargetingGetter(
      "getCrashData",
      null,
      FRECENT_SITES_UPDATE_INTERVAL,
      {
        async getCrashData() {
          if (!Services.crashmanager) {
            return [];
          }
          const crashes = await Services.crashmanager.getCrashes();
          return crashes.map(crash => ({
            id: crash.id,
            date: crash.crashDate,
          }));
        },
      }
    ),
  },
};

/**
 * sortMessagesByWeightedRank
 *
 * Each message has an associated weight, which is guaranteed to be strictly
 * positive. Sort the messages so that higher weighted messages are more likely
 * to come first.
 *
 * Specifically, sort them so that the probability of message x_1 with weight
 * w_1 appearing before message x_2 with weight w_2 is (w_1 / (w_1 + w_2)).
 *
 * This is equivalent to requiring that x_1 appearing before x_2 is (w_1 / w_2)
 * "times" as likely as x_2 appearing before x_1.
 *
 * See Bug 1484996, Comment 2 for a justification of the method.
 *
 * @param {Array} messages - A non-empty array of messages to sort, all with
 *                           strictly positive weights
 * @returns the sorted array
 */
function sortMessagesByWeightedRank(messages) {
  return messages
    .map(message => ({
      message,
      rank: Math.pow(Math.random(), 1 / message.weight),
    }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ message }) => message);
}

/**
 * getSortedMessages - Given an array of Messages, applies sorting and filtering rules
 *                     in expected order.
 *
 * @param {Array<Message>} messages
 * @param {{}} options
 * @param {boolean} options.ordered - Should .order be used instead of random weighted sorting?
 * @returns {Array<Message>}
 */
export function getSortedMessages(messages, options = {}) {
  let { ordered } = { ordered: false, ...options };
  let result = messages;

  if (!ordered) {
    result = sortMessagesByWeightedRank(result);
  }

  result.sort((a, b) => {
    // Next, sort by priority
    if (a.priority > b.priority || (!isNaN(a.priority) && isNaN(b.priority))) {
      return -1;
    }
    if (a.priority < b.priority || (isNaN(a.priority) && !isNaN(b.priority))) {
      return 1;
    }

    // Sort messages with targeting expressions higher than those with none
    if (a.targeting && !b.targeting) {
      return -1;
    }
    if (!a.targeting && b.targeting) {
      return 1;
    }

    // Next, sort by order *ascending* if ordered = true
    if (ordered) {
      if (a.order > b.order || (!isNaN(a.order) && isNaN(b.order))) {
        return 1;
      }
      if (a.order < b.order || (isNaN(a.order) && !isNaN(b.order))) {
        return -1;
      }
    }

    return 0;
  });

  return result;
}

/**
 * parseAboutPageURL - Parse a URL string retrieved from about:home and about:new, returns
 *                    its type (web extenstion or custom url) and the parsed url(s)
 *
 * @param {string} url - A URL string for home page or newtab page
 * @returns  {{isWebExt: boolean, isCustomUrl: boolean, urls: {url: string, host: string}[]}}
 */
function parseAboutPageURL(url) {
  let ret = {
    isWebExt: false,
    isCustomUrl: false,
    urls: [],
  };
  if (lazy.ExtensionUtils.isExtensionUrl(url)) {
    ret.isWebExt = true;
    ret.urls.push({ url, host: "" });
  } else {
    // The home page URL could be either a single URL or a list of "|" separated URLs.
    // Note that it should work with "about:home" and "about:blank", in which case the
    // "host" is set as an empty string.
    for (const _url of url.split("|")) {
      if (!["about:home", "about:newtab", "about:blank"].includes(_url)) {
        ret.isCustomUrl = true;
      }
      try {
        const parsedURL = new URL(_url);
        const host = parsedURL.hostname.replace(/^www\./i, "");
        ret.urls.push({ url: _url, host });
      } catch (e) {}
    }
    // If URL parsing failed, just return the given url with an empty host
    if (!ret.urls.length) {
      ret.urls.push({ url, host: "" });
    }
  }

  return ret;
}

/**
 * Get the number of records in autofill storage, e.g. credit cards/addresses.
 *
 * @param  {object} [data]
 * @param  {string} [data.collectionName]
 *         The name used to specify which collection to retrieve records.
 * @param  {string} [data.searchString]
 *         The typed string for filtering out the matched records.
 * @param  {string} [data.info]
 *         The input autocomplete property's information.
 * @returns {Promise<number>} The number of matched records.
 * @see FormAutofillParent._getRecords
 */

// Attribution data can be encoded multiple times so we need this function to
// get a cleartext value.
function decodeAttributionValue(value) {
  if (!value) {
    return null;
  }

  let decodedValue = value;

  while (decodedValue.includes("%")) {
    try {
      const result = decodeURIComponent(decodedValue);
      if (result === decodedValue) {
        break;
      }
      decodedValue = result;
    } catch (e) {
      break;
    }
  }

  return decodedValue;
}

const TargetingGetters = {
  get locale() {
    return Services.locale.appLocaleAsBCP47;
  },
  get localeLanguageCode() {
    return (
      Services.locale.appLocaleAsBCP47 &&
      Services.locale.appLocaleAsBCP47.substr(0, 2)
    );
  },
  get browserSettings() {
    const { settings } = lazy.TelemetryEnvironment.currentEnvironment;
    return {
      update: settings.update,
    };
  },
  get attributionData() {
    // Attribution is determined at startup - so we can use the cached attribution at this point
    return lazy.AttributionCode.getCachedAttributionData();
  },
  get currentDate() {
    return new Date();
  },

  get canCreateSelectableProfiles() {
    if (!AppConstants.MOZ_SELECTABLE_PROFILES) {
      return false;
    }
    return lazy.SelectableProfileService?.isEnabled ?? false;
  },
  get hasSelectableProfiles() {
    return lazy.profilesCreated;
  },
  get profileAgeCreated() {
    return lazy.ProfileAge().then(times => times.created);
  },
  get profileAgeReset() {
    return lazy.ProfileAge().then(times => times.reset);
  },
  get profileLastUse() {
    // The lock file records when the profile was last used, but it can be
    // unreliable, e.g. on NFS or when the previous session ran for a very long
    // time. Use the prefs.js modification time as a backstop. See bug 1054947
    // and related bugs.
    return Math.max(
      Services.appinfo.replacedLockTime,
      Services.prefs.userPrefsFileLastModifiedAtStartup
    );
  },
  get canResetProfile() {
    return lazy.ResetProfile.resetSupported();
  },
  get isFirefoxReinstalled() {
    return lazy.ReinstallCheck.wasReinstalled;
  },

  get xpinstallEnabled() {
    return lazy.isXPIInstallEnabled;
  },
  get addonsInfo() {
    return lazy.AddonManager.getActiveAddons(["extension", "service"]).then(
      ({ addons, fullData }) => {
        const info = {};
        let hasInstalledAddons = false;
        for (const addon of addons) {
          info[addon.id] = {
            version: addon.version,
            type: addon.type,
            isSystem: addon.isSystem,
            isWebExtension: addon.isWebExtension,
            hidden: addon.hidden,
            isBuiltin: addon.isBuiltin,
          };
          if (fullData) {
            Object.assign(info[addon.id], {
              name: addon.name,
              userDisabled: addon.userDisabled,
              installDate: addon.installDate,
            });
          }
          // special-powers and mochikit are addons installed in tests that
          // are not "isSystem" or "isBuiltin"
          const testAddons = [
            "special-powers@mozilla.org",
            "mochikit@mozilla.org",
          ];
          if (
            !addon.isSystem &&
            !addon.isBuiltin &&
            !testAddons.includes(addon.id)
          ) {
            hasInstalledAddons = true;
          }
        }
        return { addons: info, isFullData: fullData, hasInstalledAddons };
      }
    );
  },
  get searchEngines() {
    const NONE = { installed: [], current: "" };

    return new Promise(resolve => {
      // Note: calling getAppProvidedEngines, calls SearchService.init which
      // ensures this code is only executed after Search has been initialized.
      lazy.SearchService.getAppProvidedEngines()
        .then(engines => {
          let { defaultEngine } = lazy.SearchService;
          let hasEnteredSearchMode = Object.fromEntries(
            engines.map(e => [e.id, e.hasBeenUsed])
          );

          resolve({
            // Skip reporting the id for third party engines.
            current:
              defaultEngine instanceof lazy.AppProvidedConfigEngine
                ? defaultEngine.id
                : null,
            // We don't need to filter the id here, as getAppProvidedEngines has
            // already done that for us.
            installed: engines.map(engine => engine.id),
            hasEnteredSearchMode,
          });
        })
        .catch(() => resolve(NONE));
    });
  },
  get recentSearchCount() {
    const RECENT_SEARCH_WINDOW_DAYS = 28;
    // FormHistory times are in microseconds, so we need to multiply by 1000 to get the correct time.
    const lastUsedStart =
      (Date.now() - RECENT_SEARCH_WINDOW_DAYS * 24 * 60 * 60 * 1000) * 1000;
    return lazy.FormHistory.count({
      fieldname: lazy.searchFormHistoryFieldname,
      lastUsedStart,
    }).catch(() => 0);
  },
  get isDefaultBrowser() {
    return QueryCache.getters.isDefaultBrowser.get().catch(() => null);
  },
  get isDefaultBrowserUncached() {
    return ShellService.isDefaultBrowserAsync();
  },
  get hasAttemptedSetDefault() {
    return ShellService.attemptedSetDefaultThisSession;
  },

  get devToolsOpenedCount() {
    return lazy.devtoolsSelfXSSCount;
  },
  get topFrecentSites() {
    return QueryCache.queries.TopFrecentSites.get().then(sites =>
      sites.map(site => ({
        url: site.url,
        host: new URL(site.url).hostname,
        frecency: site.frecency,
        lastVisitDate: site.lastVisitDate,
      }))
    );
  },
  get recentBookmarks() {
    return QueryCache.queries.RecentBookmarks.get();
  },

  get totalBookmarksCount() {
    return QueryCache.queries.TotalBookmarksCount.get();
  },
  get firefoxVersion() {
    return parseInt(AppConstants.MOZ_APP_VERSION.match(/\d+/), 10);
  },
  get region() {
    return lazy.Region.home || "";
  },

  get savedTabGroups() {
    return lazy.SessionStore.getSavedTabGroups().length;
  },
  get currentTabGroups() {
    let win = lazy.BrowserWindowTracker.getTopWindow({
      allowFromInactiveWorkspace: true,
    });
    // If there's no window, there can't be any current tab groups.
    if (!win) {
      return 0;
    }
    let totalTabGroups = win.gBrowser.getAllTabGroups().length;
    return totalTabGroups;
  },
  get tabsOpenInTopWindow() {
    let win = lazy.BrowserWindowTracker.getTopWindow({
      allowFromInactiveWorkspace: true,
    });
    if (!win) {
      return 0;
    }
    return win.gBrowser.tabs.length;
  },

  get hasPinnedTabs() {
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      if (win.closed || !win.gBrowser) {
        continue;
      }
      if (win.gBrowser.visibleTabs.filter(t => t.pinned).length) {
        return true;
      }
    }

    return false;
  },

  get totalBlockedCount() {
    return lazy.TrackingDBService.sumAllEvents();
  },
  get blockedCountByType() {
    const idToTextMap = new Map([
      [Ci.nsITrackingDBService.TRACKERS_ID, "trackerCount"],
      [Ci.nsITrackingDBService.TRACKING_COOKIES_ID, "cookieCount"],
      [Ci.nsITrackingDBService.CRYPTOMINERS_ID, "cryptominerCount"],
      [Ci.nsITrackingDBService.FINGERPRINTERS_ID, "fingerprinterCount"],
      [Ci.nsITrackingDBService.SOCIAL_ID, "socialCount"],
    ]);

    const dateTo = new Date();
    const dateFrom = new Date(dateTo.getTime() - 42 * 24 * 60 * 60 * 1000);
    return lazy.TrackingDBService.getEventsByDateRange(dateFrom, dateTo).then(
      eventsByDate => {
        let totalEvents = {};
        for (let blockedType of idToTextMap.values()) {
          totalEvents[blockedType] = 0;
        }

        return eventsByDate.reduce((acc, day) => {
          const type = day.getResultByName("type");
          const count = day.getResultByName("count");
          acc[idToTextMap.get(type)] = acc[idToTextMap.get(type)] + count;
          return acc;
        }, totalEvents);
      }
    );
  },

  get platformName() {
    return AppConstants.platform;
  },
  get userId() {
    return lazy.ClientEnvironmentBase.legacyRandomizationId;
  },
  get profileRestartCount() {
    // Counter starts at 1 when a profile is created, substract 1 so the value
    // returned matches expectations
    return (
      lazy.TelemetrySession.getMetadata("targeting").profileSubsessionCounter -
      1
    );
  },
  get homePageSettings() {
    const url = lazy.HomePage.get();
    const { isWebExt, isCustomUrl, urls } = parseAboutPageURL(url);

    return {
      isWebExt,
      isCustomUrl,
      urls,
      isDefault: lazy.HomePage.isDefault,
      isLocked: lazy.HomePage.locked,
    };
  },
  get newtabSettings() {
    const url = lazy.AboutNewTab.newTabURL;
    const { isWebExt, isCustomUrl, urls } = parseAboutPageURL(url);

    return {
      isWebExt,
      isCustomUrl,
      isDefault: url === "about:blank",
      url: urls[0].url,
      host: urls[0].host,
    };
  },

  get isMajorUpgrade() {
    return lazy.BrowserHandler.majorUpgrade;
  },

  get hasActiveEnterprisePolicies() {
    return Services.policies.status === Services.policies.ACTIVE;
  },

  get userMonthlyActivity() {
    return QueryCache.queries.UserMonthlyActivity.get();
  },

  get allowedNotificationOrigins() {
    // getAllByTypes returns denials as well as grants.
    return Services.perms
      .getAllByTypes(["desktop-notification"])
      .filter(perm => perm.capability === Services.perms.ALLOW_ACTION).length;
  },

  get activeWebPushSubscriptionCount() {
    return (async () => {
      if (!Services.prefs.getBoolPref("dom.push.enabled", false)) {
        return 0;
      }
      // Targeting may be evaluated during startup before the push service has
      // started, so return the count saved during the last session until the
      // push service is ready.
      if (
        !Cu.isESModuleLoaded(PUSH_SERVICE_SYS_MJS) ||
        !lazy.PushService.isReady
      ) {
        return Services.prefs.getIntPref(WEB_PUSH_SUBSCRIPTION_COUNT_PREF, 0);
      }
      const count = (await lazy.PushService.getAllUnexpiredNonSystem()).length;
      Services.prefs.setIntPref(WEB_PUSH_SUBSCRIPTION_COUNT_PREF, count);
      return count;
    })();
  },

  get userPrefersReducedMotion() {
    return Services.appinfo.prefersReducedMotion;
  },

  /**
   * The distribution id, if any.
   *
   * @return {string}
   */
  get distributionId() {
    return Services.prefs
      .getDefaultBranch(null)
      .getCharPref("distribution.id", "");
  },

  /**
   * Where the Firefox View button is shown, if at all.
   *
   * @return {string} container of the button if it is shown in the toolbar/overflow menu
   * @return {string} `null` if the button has been removed
   */
  get fxViewButtonAreaType() {
    let button = lazy.CustomizableUI.getWidget("firefox-view-button");
    return button.areaType;
  },

  get alltabsButtonAreaType() {
    let button = lazy.CustomizableUI.getWidget("alltabs-button");
    return button.areaType;
  },

  get forgetButtonAreaType() {
    let button = lazy.CustomizableUI.getWidget("panic-button");
    return button.areaType;
  },

  /**
   * Has the user ever used the Migration Wizard to migrate bookmarks?
   *
   * @return {boolean} `true` if bookmark migration has occurred.
   */
  get hasMigratedBookmarks() {
    return lazy.hasMigratedBookmarks;
  },

  /**
   * Has the user ever used the Migration Wizard to migrate history?
   *
   * @return {boolean} `true` if history migration has occurred.
   */
  get hasMigratedHistory() {
    return lazy.hasMigratedHistory;
  },

  /**
   * Whether the user installed Firefox via the RTAMO flow.
   *
   * @return {boolean} `true` when RTAMO has been used to download Firefox,
   * `false` otherwise.
   */
  get isRTAMO() {
    const { attributionData } = this;

    return (
      attributionData?.source === "addons.mozilla.org" &&
      !!decodeAttributionValue(attributionData?.content)?.startsWith("rta:")
    );
  },

  /**
   * Whether the user installed via the device migration flow.
   *
   * @return {boolean} `true` when the link to download the browser was part
   * of guidance for device migration. `false` otherwise.
   */
  get isDeviceMigration() {
    const { attributionData } = this;

    return attributionData?.campaign === "migration";
  },

  /**
   * The values of the height and width available to the browser to display
   * web content. The available height and width are each calculated taking
   * into account the presence of menu bars, docks, and other similar OS elements
   *
   * @returns {object} resolution The resolution object containing width and height
   * @returns {number} resolution.width The available width of the primary monitor
   * @returns {number} resolution.height The available height of the primary monitor
   */
  get primaryResolution() {
    const { primaryScreen } = lazy.ScreenManager;
    const { defaultCSSScaleFactor } = primaryScreen;
    let availDeviceLeft = {};
    let availDeviceTop = {};
    let availDeviceWidth = {};
    let availDeviceHeight = {};
    primaryScreen.GetAvailRect(
      availDeviceLeft,
      availDeviceTop,
      availDeviceWidth,
      availDeviceHeight
    );
    return {
      width: Math.floor(availDeviceWidth.value / defaultCSSScaleFactor),
      height: Math.floor(availDeviceHeight.value / defaultCSSScaleFactor),
    };
  },

  get archBits() {
    let bits = null;
    try {
      bits = Services.sysinfo.getProperty("archbits", null);
    } catch (_e) {
      // getProperty can throw if the memsize does not exist
    }
    if (bits) {
      bits = Number(bits);
    }
    return bits;
  },

  get systemArch() {
    try {
      return Services.sysinfo.get("arch");
    } catch (_e) {
      return null;
    }
  },

  get memoryMB() {
    let memory = null;
    try {
      memory = Services.sysinfo.getProperty("memsize", null);
    } catch (_e) {
      // getProperty can throw if the memsize does not exist
    }
    if (memory) {
      memory = Number(memory) / 1024 / 1024;
    }
    return memory;
  },

  get totalSearches() {
    return lazy.totalSearches;
  },

  get profileGroupId() {
    return QueryCache.getters.profileGroupId.get();
  },

  get currentProfileId() {
    if (!lazy.SelectableProfileService.currentProfile) {
      return "";
    }
    return lazy.SelectableProfileService.currentProfile.id.toString();
  },

  get profileGroupProfileCount() {
    return QueryCache.getters.profileGroupProfileCount.get();
  },

  get buildId() {
    return parseInt(AppConstants.MOZ_BUILDID, 10);
  },

  get backupsInfo() {
    return QueryCache.getters.backupsInfo.get().catch(() => null);
  },

  get backupArchiveEnabled() {
    let bs;
    try {
      bs = lazy.BackupService.get();
    } catch {
      bs = lazy.BackupService.init();
    }
    return bs.archiveEnabledStatus.enabled;
  },

  get backupRestoreEnabled() {
    let bs;
    try {
      bs = lazy.BackupService.get();
    } catch {
      bs = lazy.BackupService.init();
    }
    return bs.restoreEnabledStatus.enabled;
  },

  get isEncryptedBackup() {
    const isEncryptedBackup =
      Services.prefs.getStringPref(
        "messaging-system-action.backupChooser",
        null
      ) === "full";
    return isEncryptedBackup;
  },

  get isPrivateWindow() {
    let win = lazy.BrowserWindowTracker.getTopWindow({
      allowFromInactiveWorkspace: true,
    });
    // There may be no browser window during startup.
    if (!win) {
      return false;
    }
    return lazy.PrivateBrowsingUtils.isWindowPrivate(win);
  },

  get canRestoreLastSession() {
    return lazy.SessionStore.canRestoreLastSession;
  },

  get autoRestoreSessionEnabled() {
    return Services.prefs.getIntPref("browser.startup.page") === 3;
  },

  /**
   * @returns {Promise<number>}
   *   The total number of tab notes the user has stored in their current profile.
   */
  get tabNotesCount() {
    return lazy.TabNotes.init().then(() => lazy.TabNotes.count());
  },

  // Number of weekdays in the past month the user was active
  get userWeekdaysActiveInLastMonth() {
    return QueryCache.queries.UserMonthlyActivity.get().then(activity => {
      return activity.filter(entry => {
        const [year, month, date] = String(entry[1]).split("-").map(Number);
        //JavaScript's Date constructor takes a 0-indexed month — January is 0, December is 11. So if the date string is "2024-01-08", splitting gives you month = 1, and you need to pass 0 to get January.
        const day = new Date(year, month - 1, date).getDay(); // 0 = Sun, 6 = Sat, local time avoids UTC shift
        return day !== 0 && day !== 6;
      }).length;
    });
  },

  // Number of days in the past month with 100+ site visits
  get userActiveDaysWithHundredPlusSites() {
    return QueryCache.queries.UserMonthlyActivity.get().then(activity => {
      return activity.filter(entry => entry[0] >= 100).length;
    });
  },

  /**
   * Whether Nimbus has loaded remote experiments at least once.
   *
   * @return {boolean}
   */
  get experimentsLoaded() {
    try {
      // If Nimbus experiments are disabled, we can consider them loaded
      if (!lazy.ExperimentAPI.enabled) {
        return true;
      }
      // Check if the loader has updated recipes at least once
      const hasUpdated = lazy.ExperimentAPI._rsLoader?._hasUpdatedOnce ?? false;
      return hasUpdated;
    } catch (e) {
      lazy.log.error("nimbusExperimentsLoaded check failed", e);
      return false;
    }
  },

  /**
   * The total number of crashes the user has experienced, as recorded by the
   * crash manager at crash time (independent of report submission).
   *
   * @returns {Promise<number>}
   */
  get crashCount() {
    return QueryCache.getters.crashData.get().then(crashes => crashes.length);
  },

  /**
   * The number of days since the most recent crash, as recorded by the crash
   * manager at crash time (independent of report submission). If there are no
   * recorded crashes, returns `null`.
   *
   * @returns {Promise<number|null>}
   */
  get daysSinceLastCrash() {
    return QueryCache.getters.crashData.get().then(crashes => {
      if (!crashes.length) {
        return null;
      }
      const mostRecent = Math.max(...crashes.map(c => c.date));
      return Math.floor((Date.now() - mostRecent) / (24 * 60 * 60 * 1000));
    });
  },

  /**
   * The number of crashes the user has experienced in the last 24 hours, as
   * recorded by the crash manager at crash time (independent of report
   * submission).
   *
   * @returns {Promise<number>}
   */
  get crashCountInLastDay() {
    return QueryCache.getters.crashData.get().then(crashes => {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      return crashes.filter(c => c.date >= cutoff).length;
    });
  },

  /**
   * The number of crashes the user has experienced in the last 7 days, as
   * recorded by the crash manager at crash time (independent of report
   * submission).
   *
   * @returns {Promise<number>}
   */
  get crashCountInLastWeek() {
    return QueryCache.getters.crashData.get().then(crashes => {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      return crashes.filter(c => c.date >= cutoff).length;
    });
  },

  /**
   * Whether the previous browser session ended in a crash.
   *
   * @returns {boolean}
   */
  get previousSessionCrashed() {
    return lazy.SessionStartup.previousSessionCrashed;
  },
};

/**
 * Sentinel rejection thrown by per-property promises in
 * `ASRouterTargeting.getEnvironmentSnapshot` when `quit-application`
 * fires while the property is still being awaited. Lets the caller
 * tell a shutdown-induced drop from a real per-property failure.
 */
class QuitDuringSnapshotError extends Error {}

export const ASRouterTargeting = {
  Environment: TargetingGetters,

  /**
   * Snapshot the current targeting environment.
   *
   * Asynchronous getters are handled.  Getters that throw or reject
   * are ignored.
   *
   * Leftward (earlier) targets supercede rightward (later) targets, just like
   * `TargetingContext.combineContexts`.
   *
   * @param {object} options - object containing:
   * @param {Array<object>|null} options.targets -
   *        targeting environments to snapshot; (default: `[ASRouterTargeting.Environment]`)
   * @return {object} snapshot of target with `environment` object and `version` integer.
   */
  async getEnvironmentSnapshot({
    targets = [ASRouterTargeting.Environment],
  } = {}) {
    // Each per-property promise races its resolution against this shared
    // `quit-application` observer. Without the race, a property whose
    // resolver waits on something that does not unblock until after
    // shutdown (notably `UpdateService.waitForOtherInstances`, which
    // can hang for hours when a second Firefox instance holds the update
    // lock) keeps the `targeting.snapshot` JSON store's
    // `IOUtils.profileBeforeChange` blocker pending until AsyncShutdown
    // crashes the process. See bug 1830551.
    let quitObserver;
    const quitApplication = new Promise((_unused, reject) => {
      quitObserver = {
        QueryInterface: ChromeUtils.generateQI(["nsIObserver"]),
        observe() {
          reject(
            new QuitDuringSnapshotError(
              "shutting down, so not querying targeting environment"
            )
          );
        },
      };
      Services.obs.addObserver(quitObserver, "quit-application");
    });
    // Absorb the rejection if no per-property race ever subscribes (eg.
    // short-lived snapshots that finish before `quit-application` fires).
    quitApplication.catch(() => {});

    async function resolve(object) {
      if (typeof object === "object" && object !== null) {
        if (Array.isArray(object)) {
          return Promise.all(object.map(async item => resolve(await item)));
        }

        if (object instanceof Date) {
          return object;
        }

        // One promise for each named property. Label promises with property name.
        const promises = Object.keys(object).map(async key => {
          // Fast path: if shutdown has already started by the time this
          // property is evaluated, bail before invoking the getter. The
          // race below handles the case where shutdown starts mid-await.
          if (Services.startup.shuttingDown) {
            throw new QuitDuringSnapshotError(
              "shutting down, so not querying targeting environment"
            );
          }

          const property = await Promise.race([object[key], quitApplication]);
          const value = await resolve(property);

          return [key, value];
        });

        const resolved = {};
        for (const result of await Promise.allSettled(promises)) {
          // Drop rejected properties. The sentinel `QuitDuringSnapshotError`
          // distinguishes a quit-induced drop from a property's own
          // resolver rejecting; both are silently ignored today, but the
          // distinction is preserved so future diagnostics can branch on it.
          if (result.status === "fulfilled") {
            const [key, value] = result.value;
            resolved[key] = value;
          }
        }

        return resolved;
      }

      return object;
    }

    try {
      // We would like to use `TargetingContext.combineContexts`, but `Proxy`
      // instances complicate iterating with `Object.keys`.  Instead, merge by
      // hand after resolving.
      const environment = {};
      for (let target of targets.toReversed()) {
        Object.assign(environment, await resolve(target));
      }

      // Should we need to migrate in the future.
      const snapshot = { environment, version: 1 };

      return snapshot;
    } finally {
      Services.obs.removeObserver(quitObserver, "quit-application");
    }
  },

  /**
   * Return the list of trigger objects for a message, normalizing the singular
   * `trigger` and plural `triggers` forms. When both are present, `triggers`
   * takes precedence.
   *
   * @param {object} message An AS router message
   * @returns {Array<object>} The message's triggers, or an empty array.
   */
  getMessageTriggers(message) {
    if (Array.isArray(message?.triggers)) {
      return message.triggers;
    }
    return message?.trigger ? [message.trigger] : [];
  },

  isTriggerMatch(trigger = {}, candidateMessageTrigger = {}) {
    if (trigger.id !== candidateMessageTrigger.id) {
      return false;
    } else if (
      !candidateMessageTrigger.params &&
      !candidateMessageTrigger.patterns
    ) {
      return true;
    }

    if (!trigger.param) {
      return false;
    }

    return (
      (candidateMessageTrigger.params &&
        trigger.param.host &&
        candidateMessageTrigger.params.includes(trigger.param.host)) ||
      (candidateMessageTrigger.params &&
        trigger.param.type &&
        candidateMessageTrigger.params.filter(t => t === trigger.param.type)
          .length) ||
      (candidateMessageTrigger.params &&
        trigger.param.type &&
        candidateMessageTrigger.params.filter(
          t => (t & trigger.param.type) === t
        ).length) ||
      (candidateMessageTrigger.patterns &&
        trigger.param.url &&
        new MatchPatternSet(candidateMessageTrigger.patterns).matches(
          trigger.param.url
        ))
    );
  },

  /**
   * getCachedEvaluation - Return a cached jexl evaluation if available
   *
   * @param {string} targeting JEXL expression to lookup
   * @returns {obj|null} Object with value result or null if not available
   */
  getCachedEvaluation(targeting) {
    if (jexlEvaluationCache.has(targeting)) {
      const { timestamp, value } = jexlEvaluationCache.get(targeting);
      if (Date.now() - timestamp <= CACHE_EXPIRATION) {
        return { value };
      }
      jexlEvaluationCache.delete(targeting);
    }

    return null;
  },

  /**
   * checkMessageTargeting - Checks is a message's targeting parameters are satisfied
   *
   * @param {*} message An AS router message
   * @param {obj} targetingContext a TargetingContext instance complete with eval environment
   * @param {func} onError A function to handle errors (takes two params; error, message)
   * @param {boolean} shouldCache Should the JEXL evaluations be cached and reused.
   * @returns
   */
  async checkMessageTargeting(message, targetingContext, onError, shouldCache) {
    lazy.log.debug(
      "in checkMessageTargeting, arguments = ",
      Array.from(arguments) // eslint-disable-line prefer-rest-params
    );

    const targeting = message.targeting || "true";

    let result;
    try {
      if (shouldCache) {
        result = this.getCachedEvaluation(targeting);
        if (result) {
          return result.value;
        }
      }
      // Used to report the source of the targeting error in the case of
      // undesired events
      targetingContext.setTelemetrySource(message.id);
      result = await targetingContext.evalWithDefault(targeting);
      if (shouldCache) {
        jexlEvaluationCache.set(targeting, {
          timestamp: Date.now(),
          value: result,
        });
      }
    } catch (error) {
      if (onError) {
        onError(error, message);
      }
      console.error(error);
      result = false;
    }
    return result;
  },

  _isMessageMatch(
    message,
    trigger,
    targetingContext,
    onError,
    shouldCache = false
  ) {
    const messageTriggers = this.getMessageTriggers(message);
    return (
      message &&
      // If a trigger with an id was passed, the message must have a matching
      // trigger. Otherwise, only untriggered messages are eligible.
      (trigger?.id
        ? messageTriggers.some(mt => this.isTriggerMatch(trigger, mt))
        : !messageTriggers.length) &&
      this.checkMessageTargeting(
        message,
        targetingContext,
        onError,
        shouldCache
      )
    );
  },

  /**
   * findMatchingMessage - Given an array of messages, returns one message
   *                       whos targeting expression evaluates to true
   *
   * @param {Array<Message>} messages An array of AS router messages
   * @param {trigger} string A trigger expression if a message for that trigger is desired
   * @param {obj|null} context A FilterExpression context. Defaults to TargetingGetters above.
   * @param {func} onError A function to handle errors (takes two params; error, message)
   * @param {func} ordered An optional param when true sort message by order specified in message
   * @param {boolean} shouldCache Should the JEXL evaluations be cached and reused.
   * @param {boolean} returnAll Should we return all matching messages, not just the first one found.
   * @returns {obj|Array<Message>} If returnAll is false, a single message. If returnAll is true, an array of messages.
   */
  async findMatchingMessage({
    messages,
    trigger = {},
    context = {},
    onError,
    ordered = false,
    shouldCache = false,
    returnAll = false,
  }) {
    const sortedMessages = getSortedMessages(messages, { ordered });
    lazy.log.debug("in findMatchingMessage, sortedMessages = ", sortedMessages);
    const matching = returnAll ? [] : null;
    const targetingContext = new lazy.TargetingContext(
      lazy.TargetingContext.combineContexts(
        context,
        this.Environment,
        trigger.context || {}
      )
    );

    const isMatch = candidate =>
      this._isMessageMatch(
        candidate,
        trigger,
        targetingContext,
        onError,
        shouldCache
      );

    for (const candidate of sortedMessages) {
      if (await isMatch(candidate)) {
        // If not returnAll, we should return the first message we find that matches.
        if (!returnAll) {
          return candidate;
        }

        matching.push(candidate);
      }
    }
    return matching;
  },
};

/**
 * Re-evaluates the Nimbus recipes that include the `includeForWebPush` feature
 * once the push service starts.
 */
export const WebPushTargeting = {
  async init() {
    if (!Services.prefs.getBoolPref("dom.push.enabled", false)) {
      return;
    }
    try {
      await lazy.PushService.ready();
      await lazy.ExperimentAPI.updateRecipesForFeatures(
        "push-service-activated",
        ["includeForWebPush"]
      );
    } catch (e) {
      console.error("Failed to re-evaluate web push recipes:", e);
    }
  },
};
