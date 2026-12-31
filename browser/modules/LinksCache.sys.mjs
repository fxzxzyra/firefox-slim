/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// This should be slightly less than SYSTEM_TICK_INTERVAL as timer
// comparisons are too exact while the async/await functionality will make the
// last recorded time a little bit later. This causes the comparasion to skip
// updates.
// It should be 10% less than SYSTEM_TICK to update at least once every 5 mins.
// https://github.com/mozilla/activity-stream/pull/3695#discussion_r144678214
const EXPIRATION_TIME = 4.5 * 60 * 1000; // 4.5 minutes

export class LinksCache {
  constructor(getLinks, { properties = [], shouldRefresh = () => false } = {}) {
    this.getLinks = getLinks;
    this.properties = properties;
    this.shouldRefresh = shouldRefresh;
    this.clear();
  }

  /**
   * Clear the cached data.
   */
  clear() {
    this.cache = Promise.resolve([]);
    this.lastOptions = {};
    this.expire();
  }

  /**
   * Force the next request to update the cache.
   */
  expire() {
    delete this.lastUpdate;
  }

  /**
   * Request data and update the cache if necessary.
   *
   * @param {object} options Optional data to pass to the underlying method.
   * @returns {promise(array)} Links array with objects that can be modified.
   */
  async request(options = {}) {
    // Update the cache if the data has been expired
    const now = Date.now();
    if (
      this.lastUpdate === undefined ||
      now > this.lastUpdate + EXPIRATION_TIME ||
      // Allow custom rules around refreshing based on options
      this.shouldRefresh(this.lastOptions, options)
    ) {
      // Update request state early so concurrent requests can refer to it
      this.lastOptions = options;
      this.lastUpdate = now;

      this.cache = this.#refresh(this.cache, options);
    }

    const current = this.cache;
    try {
      const links = await current;
      return links.map(link => link && { ...link });
    } catch (error) {
      if (current === this.cache) {
        this.clear();
      }
      throw error;
    }
  }

  async #refresh(previous, options) {
    // An earlier request may still be in flight when the cache expires.
    const oldLinks = await previous.catch(() => []);
    const links = await this.getLinks(options);
    if (!this.properties.length) {
      return links.map(link => link && { ...link });
    }

    const byURL = new Map();
    for (const link of oldLinks) {
      if (link) {
        byURL.set(link.url, link);
      }
    }

    return links.map(link => {
      if (!link) {
        return link;
      }
      const copy = { ...link };
      const old = byURL.get(link.url);
      for (const property of this.properties) {
        if (old?.[property] !== undefined) {
          copy[property] = old[property];
        }
      }
      // Updates from outstanding icon requests follow the URL across refreshes.
      copy.__sharedCache = old?.__sharedCache ?? {};
      copy.__sharedCache.updateLink = (property, value) => {
        copy[property] = value;
      };
      return copy;
    });
  }
}
