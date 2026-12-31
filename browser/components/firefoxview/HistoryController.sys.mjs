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
 * @property {string} domain
 * @property {HistoryVisit[]} items
 * @property {string} l10nId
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
  #todaysDate;
  #yesterdaysDate;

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
    visit.icon = `page-icon:${visit.url}`;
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
        this.#setTodaysDate();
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

  #setTodaysDate() {
    const now = new Date();
    this.#todaysDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    this.#yesterdaysDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1
    );
  }

  /**
   * Get a list of visits, sorted by date, in reverse chronological order.
   *
   * @param {Map<number, HistoryVisit[]>} historyMap
   * @returns {CardEntry[]}
   */
  #getVisitsForDate(historyMap) {
    const entries = [];
    const visitsFromToday = this.#getVisitsFromToday(historyMap);
    const visitsFromYesterday = this.#getVisitsFromYesterday(historyMap);
    const visitsByDay = this.#getVisitsByDay(historyMap);
    const visitsByMonth = this.#getVisitsByMonth(historyMap);

    // Add visits from today and yesterday.
    if (visitsFromToday.length) {
      entries.push({
        l10nId: "firefoxview-history-date-today",
        items: visitsFromToday,
      });
    }
    if (visitsFromYesterday.length) {
      entries.push({
        l10nId: "firefoxview-history-date-yesterday",
        items: visitsFromYesterday,
      });
    }

    // Add visits from this month, grouped by day.
    visitsByDay.forEach(visits => {
      entries.push({
        l10nId: "firefoxview-history-date-this-month",
        items: visits,
      });
    });

    // Add visits from previous months, grouped by month.
    visitsByMonth.forEach(visits => {
      entries.push({
        l10nId: "firefoxview-history-date-prev-month",
        items: visits,
      });
    });
    for (const entry of entries) {
      const date = entry.items[0].date;
      const monthly = entry.l10nId === "firefoxview-history-date-prev-month";
      const beginDate = new Date(
        date.getFullYear(),
        date.getMonth(),
        monthly ? 1 : date.getDate()
      );
      let endDate = new Date(
        date.getFullYear(),
        date.getMonth() + (monthly ? 1 : 0),
        monthly ? 1 : date.getDate() + 1
      );
      if (monthly && this.#yesterdaysDate < endDate) {
        endDate = this.#yesterdaysDate;
      }
      entry.dateRange = { beginDate, endDate };
    }
    return entries;
  }

  #getVisitsFromToday(cachedHistory) {
    const mapKey = this.placesQuery.getStartOfDayTimestamp(this.#todaysDate);
    const visits = cachedHistory.get(mapKey) ?? [];
    return [...visits];
  }

  #getVisitsFromYesterday(cachedHistory) {
    const mapKey = this.placesQuery.getStartOfDayTimestamp(
      this.#yesterdaysDate
    );
    const visits = cachedHistory.get(mapKey) ?? [];
    return [...visits];
  }

  /**
   * Get a list of visits per day for each day on this month, excluding today
   * and yesterday.
   *
   * @param {CachedHistory} cachedHistory
   *   The history cache to process.
   * @returns {HistoryVisit[][]}
   *   A list of visits for each day.
   */
  #getVisitsByDay(cachedHistory) {
    const visitsPerDay = [];
    for (const [time, visits] of cachedHistory.entries()) {
      const date = new Date(time);
      if (
        this.#isSameDate(date, this.#todaysDate) ||
        this.#isSameDate(date, this.#yesterdaysDate)
      ) {
        continue;
      } else if (!this.#isSameMonth(date, this.#todaysDate)) {
        break;
      } else {
        visitsPerDay.push(visits);
      }
    }
    return visitsPerDay;
  }

  /**
   * Get a list of visits per month for each month, excluding this one, and
   * excluding yesterday's visits if yesterday happens to fall on the previous
   * month.
   *
   * @param {CachedHistory} cachedHistory
   *   The history cache to process.
   * @returns {HistoryVisit[][]}
   *   A list of visits for each month.
   */
  #getVisitsByMonth(cachedHistory) {
    const visitsPerMonth = [];
    let previousMonth = null;
    for (const [time, visits] of cachedHistory.entries()) {
      const date = new Date(time);
      if (
        this.#isSameMonth(date, this.#todaysDate) ||
        this.#isSameDate(date, this.#yesterdaysDate)
      ) {
        continue;
      }
      const month = this.placesQuery.getStartOfMonthTimestamp(date);
      if (month !== previousMonth) {
        visitsPerMonth.push(visits);
      } else {
        visitsPerMonth[visitsPerMonth.length - 1] = visitsPerMonth
          .at(-1)
          .concat(visits);
      }
      previousMonth = month;
    }
    return visitsPerMonth;
  }

  /**
   * Given two date instances, check if their dates are equivalent.
   *
   * @param {Date} dateToCheck
   * @param {Date} date
   * @returns {boolean}
   *   Whether both date instances have equivalent dates.
   */
  #isSameDate(dateToCheck, date) {
    return (
      dateToCheck.getDate() === date.getDate() &&
      this.#isSameMonth(dateToCheck, date)
    );
  }

  /**
   * Given two date instances, check if their months are equivalent.
   *
   * @param {Date} dateToCheck
   * @param {Date} month
   * @returns {boolean}
   *   Whether both date instances have equivalent months.
   */
  #isSameMonth(dateToCheck, month) {
    return (
      dateToCheck.getMonth() === month.getMonth() &&
      dateToCheck.getFullYear() === month.getFullYear()
    );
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
