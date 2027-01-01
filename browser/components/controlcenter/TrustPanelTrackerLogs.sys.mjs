/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Content-blocking logs of the pages visited on the current site, per tab.
 *
 * Keyed by the browser's `permanentKey`, which moves with the tab between
 * windows, so the trust panel's cumulative tracker count survives moving a
 * tab. Lives in a module rather than in a window so that every window sees the
 * same logs, and so they outlive the window a tab was moved out of.
 *
 * @type {WeakMap<object, {site: string, pages: Map<number, {log: object, events: number}>}>}
 * Pages are keyed by inner window ID in order of first visit.
 */
const siteLogsByTab = new WeakMap();

export const TrustPanelTrackerLogs = {
  /**
   * Store the content-blocking log of a page. If the page is on a different
   * site than the logs stored for its tab, those are dropped first.
   *
   * @param {MozBrowser} browser - The page's browser.
   * @param {string} site - The site the page is on.
   * @param {number} innerWindowId - The page's inner window ID.
   * @param {string} log - The page's content-blocking log, as JSON.
   * @param {number} events - Content-blocking flags for the same document.
   */
  record(browser, site, innerWindowId, log, events) {
    const key = browser.permanentKey;
    if (!key) {
      return;
    }
    let siteLogs = siteLogsByTab.get(key);
    if (siteLogs?.site !== site) {
      siteLogs = { site, pages: new Map() };
      siteLogsByTab.set(key, siteLogs);
    }
    // Parsed here so the logs belong to this module rather than to the window
    // the tab was in, which may close after the tab is moved.
    siteLogs.pages.set(innerWindowId, { log: JSON.parse(log), events });
  },

  /**
   * @param {MozBrowser} browser
   * @returns {{logs: object[], events: number}} Logs in first-visit order
   *   and the combined blocking flags for those documents.
   */
  getTrackerData(browser) {
    const pages = siteLogsByTab.get(browser.permanentKey)?.pages;
    const logs = [];
    let events = 0;
    if (pages) {
      for (const page of pages.values()) {
        logs.push(page.log);
        events |= page.events;
      }
    }
    return { logs, events };
  },
};
