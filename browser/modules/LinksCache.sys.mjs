/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const EXPIRATION_TIME = 4.5 * 60 * 1000; // 4.5 minutes

export class LinksCache {
  constructor(getLinks, { shouldRefresh = () => false } = {}) {
    this.getLinks = getLinks;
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
    await previous.catch(() => {});
    const links = await this.getLinks(options);
    return links.map(link => link && { ...link });
  }
}
