/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

ChromeUtils.defineESModuleGetters(lazy, {
  Log: "resource://gre/modules/Log.sys.mjs",
  PlacesQuery: "resource://gre/modules/PlacesQuery.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  ProfileAge: "resource://gre/modules/ProfileAge.sys.mjs",
});

ChromeUtils.defineLazyGetter(lazy, "logger", () => {
  const logger = lazy.Log.repository.getLogger("FirefoxView.HistoryController");
  logger.manageLevelFromPref("browser.tabs.firefox-view.logLevel");
  logger.addAppender(
    new lazy.Log.ConsoleAppender(new lazy.Log.BasicFormatter())
  );
  return logger;
});

const HAS_IMPORTED_HISTORY_PREF = "browser.migrate.interactions.history";
const IMPORT_HISTORY_DISMISSED_PREF =
  "browser.tabs.firefox-view.importHistory.dismissed";
const IMPORT_BANNER_PROFILE_AGE_CUTOFF_DAYS = 8;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * A list of visits displayed on a card.
 *
 * @typedef {object} CardEntry
 *
 * @property {string} [domain]
 * @property {HistoryVisit[]} items
 * @property {string} [l10nId]
 * @property {boolean} [monthly]
 * @property {{beginDate: Date, endDate: Date}} [dateRange]
 */

export class HistoryController {
  /**
   * @type {{ entries: CardEntry[]; searchQuery: string; sortOption: string; sortDescending: boolean; }}
   */
  historyCache;
  host;
  searchQuery;
  sortOption;
  sortDescending;
  #profileAge = Infinity;
  #cacheRevision = 0;

  /**
   * Construct a new HistoryController.
   *
   * @param {ReactiveControllerHost} host
   *   The component that this controller is connected to.
   */
  constructor(host) {
    this.placesQuery = new lazy.PlacesQuery({ includeTags: true });
    this.searchQuery = "";
    this.sortOption = "date";
    this.sortDescending = true;
    this.historyCache = {
      entries: null,
      searchQuery: null,
      sortOption: null,
      sortDescending: null,
    };
    this.host = host;

    XPCOMUtils.defineLazyPreferenceGetter(
      this,
      "importHistoryDismissed",
      IMPORT_HISTORY_DISMISSED_PREF,
      false,
      () => host.requestUpdate()
    );
    XPCOMUtils.defineLazyPreferenceGetter(
      this,
      "hasImportedHistory",
      HAS_IMPORTED_HISTORY_PREF,
      false,
      () => host.requestUpdate()
    );

    host.addController(this);
  }

  hostConnected() {
    this.placesQuery.observeHistory(() => this.updateCache());
    if (!this.importHistoryDismissed && !this.hasImportedHistory) {
      this.#updateProfileAge();
    }
  }

  hostDisconnected() {
    ++this.#cacheRevision;
    this.placesQuery.close();
  }

  async #updateProfileAge() {
    const profileAccessor = await lazy.ProfileAge();
    const profileCreateTime = await profileAccessor.created;
    this.profileAge = (Date.now() - profileCreateTime) / MS_PER_DAY;
  }

  /**
   * The age of the current profile in days.
   *
   * @type {number}
   */
  get profileAge() {
    return this.#profileAge;
  }

  set profileAge(days) {
    this.#profileAge = days;
    this.host.requestUpdate();
  }

  /**
   * Whether to prompt the user to import history from another browser.
   *
   * @type {boolean}
   */
  get shouldShowImportBanner() {
    return (
      this.profileAge < IMPORT_BANNER_PROFILE_AGE_CUTOFF_DAYS &&
      !this.hasImportedHistory &&
      !this.importHistoryDismissed &&
      Services.policies.isAllowed("profileImport")
    );
  }

  dismissImportHistory() {
    Services.prefs.setBoolPref(IMPORT_HISTORY_DISMISSED_PREF, true);
  }

  deleteFromHistory(pages = [this.host.triggerNode]) {
    const urls = [...new Set(pages.filter(Boolean).map(page => page.url))];
    return urls.length
      ? lazy.PlacesUtils.history.remove(urls)
      : Promise.resolve(false);
  }

  async deleteHistoryGroup(group) {
    const urls = new Set();
    const hosts = new Set();
    let localFiles = false;
    if (group.dateRange) {
      const { beginDate, endDate } = group.dateRange;
      const query = lazy.PlacesUtils.history.getNewQuery();
      query.beginTime = lazy.PlacesUtils.toPRTime(beginDate);
      query.endTime = lazy.PlacesUtils.toPRTime(endDate) - 1;
      this.#collectHistoryURLs(query, urls);
    } else {
      for (const item of group.items) {
        const uri = Services.io.newURI(item.url);
        if (uri.schemeIs("file")) {
          localFiles = true;
          continue;
        }
        let host;
        try {
          host = uri.asciiHost;
        } catch {}
        if (host) {
          hosts.add(host);
        } else {
          urls.add(item.url);
        }
      }
    }
    for (const host of hosts) {
      const query = lazy.PlacesUtils.history.getNewQuery();
      query.domain = host;
      query.domainIsHost = false;
      this.#collectHistoryURLs(query, urls);
    }
    if (urls.size) {
      await lazy.PlacesUtils.history.remove([...urls]);
    }
    if (localFiles) {
      await lazy.PlacesUtils.history.removeByFilter({ host: "." });
    }
  }

  #collectHistoryURLs(query, urls) {
    const options = lazy.PlacesUtils.history.getNewQueryOptions();
    options.includeHidden = true;
    const { root } = lazy.PlacesUtils.history.executeQuery(query, options);
    try {
      root.containerOpen = true;
      for (let index = 0; index < root.childCount; index++) {
        urls.add(root.getChild(index).uri);
      }
    } finally {
      root.containerOpen = false;
    }
  }

  onSearchQuery(e) {
    this.searchQuery = e.detail.query;
    this.updateCache();
  }

  onChangeSortOption(e) {
    this.sortOption = e.target.value;
    this.sortDescending = !["site", "title", "url", "tags"].includes(
      this.sortOption
    );
    this.updateCache();
  }

  onChangeSortDirection(e) {
    this.sortDescending = e.target.value === "descending";
    this.updateCache();
  }

  get isFlatSort() {
    return this.sortOption !== "date" && this.sortOption !== "site";
  }

  get historyVisits() {
    return this.historyCache.entries || [];
  }

  get isHistoryPending() {
    return this.historyCache.entries === null;
  }

  get searchResults() {
    if (this.historyCache.searchQuery && this.historyCache.entries?.length) {
      return this.historyCache.entries[0].items;
    }
    return null;
  }

  get totalVisitsCount() {
    return this.historyVisits.reduce(
      (count, entry) => count + entry.items.length,
      0
    );
  }

  get isHistoryEmpty() {
    return !this.historyVisits.length;
  }

  /**
   * Update cached history.
   *
   * @param {CachedHistory} [historyMap]
   *   If provided, performs an update using the given data (instead of fetching
   *   it from the db).
   */
  async updateCache(historyMap) {
    const revision = ++this.#cacheRevision;
    const { searchQuery, sortOption, sortDescending } = this;
    const entries = searchQuery
      ? await this.#getVisitsForSearchQuery(searchQuery)
      : await this.#getVisitsForSortOption(sortOption, historyMap);
    if (
      revision !== this.#cacheRevision ||
      this.searchQuery !== searchQuery ||
      this.sortOption !== sortOption ||
      this.sortDescending !== sortDescending ||
      !entries
    ) {
      // This query is stale, discard results and do not update the cache / UI.
      return;
    }
    if (searchQuery || this.isFlatSort) {
      const collator = new Intl.Collator(undefined, {
        numeric: true,
        sensitivity: "base",
      });
      for (const entry of entries) {
        entry.items = [...entry.items].sort((a, b) => {
          let result;
          switch (sortOption) {
            case "title":
              result = collator.compare(a.title || a.url, b.title || b.url);
              break;
            case "tags":
              result = collator.compare(a.tags || "", b.tags || "");
              break;
            case "site":
            case "url":
              result = (a.url > b.url) - (a.url < b.url);
              break;
            case "mostvisited":
              result = a.visitCount - b.visitCount || a.date - b.date;
              break;
            default:
              result = a.date - b.date;
          }
          result ||= (a.url > b.url) - (a.url < b.url);
          return sortDescending ? -result : result;
        });
      }
    }
    for (const { items } of entries) {
      for (const item of items) {
        this.#normalizeVisit(item);
      }
    }
    this.historyCache = { entries, searchQuery, sortOption, sortDescending };
    this.host.requestUpdate();
  }

  /**
   * Normalize data for fxview-tabs-list.
   *
   * @param {HistoryVisit} visit
   *   The visit to format.
   */
  #normalizeVisit(visit) {
    visit.time = visit.date.getTime();
    // Visits are cached and can be normalized more than once, so derive `guid`
    // from the page guid captured on the first pass rather than from the
    // (already time-suffixed) `guid`, which would otherwise keep growing.
    visit.pageGuid ??= visit.guid;
    // A row identifies a page, and for the date sorts a page per day, since
    // that is how the query groups visits. Keying on the visit time instead
    // would change a row's identity every time the page is visited again.
    visit.guid =
      this.sortOption === "date"
        ? `${visit.pageGuid}|${this.placesQuery.getStartOfDayTimestamp(
            visit.date
          )}`
        : visit.pageGuid;
    visit.title = visit.title || visit.url;
    visit.secondaryL10nId = "fxviewtabrow-options-menu-button";
    visit.secondaryL10nArgs = JSON.stringify({
      tabTitle: visit.title || visit.url,
    });
  }

  async #getVisitsForSearchQuery(searchQuery) {
    let items = [];
    try {
      items = await this.placesQuery.searchHistory(searchQuery, -1);
    } catch (e) {
      lazy.logger.warn(
        "There is a new search query in progress, so cancelling this one.",
        e
      );
    }
    return [{ items }];
  }

  async #getVisitsForSortOption(sortOption, historyMap) {
    if (!historyMap) {
      const fetchedHistory = await this.#fetchHistory();
      if (!fetchedHistory) {
        return null;
      }
      historyMap = fetchedHistory;
    }
    switch (sortOption) {
      case "date":
        return this.#getVisitsForDate(historyMap);
      case "site":
        return this.#getVisitsForSite(historyMap);
      case "title":
      case "url":
      case "tags":
      case "lastvisited":
      case "mostvisited":
        return historyMap.length ? [{ items: [...historyMap] }] : [];
      default:
        return [];
    }
  }

  /**
   * Group daily visits into cards, keeping yesterday separate across months.
   *
   * @param {Map<number, HistoryVisit[]>} historyMap
   * @returns {CardEntry[]}
   */
  #getVisitsForDate(historyMap) {
    const now = new Date();
    const today = this.placesQuery.getStartOfDayTimestamp(now);
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1
    ).getTime();
    const thisMonth = this.placesQuery.getStartOfMonthTimestamp(now);
    const entries = [];
    let monthlyCard;
    for (const day of [...historyMap.keys()].sort((a, b) => b - a)) {
      const visits = historyMap.get(day);
      if (!visits.length) {
        continue;
      }
      const date = new Date(day);
      const year = date.getFullYear();
      const month = date.getMonth();
      if (day < thisMonth && day !== yesterday) {
        if (!monthlyCard || day < monthlyCard.dateRange.beginDate.getTime()) {
          const beginDate = new Date(year, month, 1);
          const endDate = new Date(
            Math.min(new Date(year, month + 1, 1).getTime(), yesterday)
          );
          monthlyCard = {
            l10nId: "firefoxview-history-date-prev-month",
            monthly: true,
            dateRange: { beginDate, endDate },
            items: [],
          };
          entries.push(monthlyCard);
        }
        for (const visit of visits) {
          monthlyCard.items.push(visit);
        }
      } else {
        let l10nId = "firefoxview-history-date-this-month";
        if (day === today) {
          l10nId = "firefoxview-history-date-today";
        } else if (day === yesterday) {
          l10nId = "firefoxview-history-date-yesterday";
        }
        entries.push({
          l10nId,
          monthly: false,
          dateRange: {
            beginDate: date,
            endDate: new Date(year, month, date.getDate() + 1),
          },
          items: [...visits],
        });
      }
    }
    return entries;
  }

  /**
   * Get a list of visits, sorted by site, in alphabetical order.
   *
   * @param {Map<string, HistoryVisit[]>} historyMap
   * @returns {CardEntry[]}
   */
  #getVisitsForSite(historyMap) {
    return Array.from(historyMap.entries(), ([domain, items]) => ({
      domain,
      items,
      l10nId: domain ? null : "firefoxview-history-site-localhost",
    })).sort((a, b) => a.domain.localeCompare(b.domain));
  }

  async #fetchHistory() {
    return this.placesQuery.getHistory({
      daysOld: Infinity,
      limit: -1,
      sortBy: this.isFlatSort ? "lastvisited" : this.sortOption,
    });
  }
}
