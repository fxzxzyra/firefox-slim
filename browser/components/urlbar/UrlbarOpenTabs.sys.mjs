/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Tracks open tabs for address-bar and desktop search. Address-bar queries
 * join the shared open-tab table through UrlbarProviderPlaces.
 */

import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = XPCOMUtils.declareLazy({
  ProvidersManager:
    "moz-src:///browser/components/urlbar/UrlbarProvidersManager.sys.mjs",
  UrlbarShared: "chrome://browser/content/urlbar/UrlbarShared.mjs",
  logger: () => lazy.UrlbarShared.getLogger({ prefix: "OpenTabs" }),
});

/**
 * Maps the open tabs by userContextId, then by groupId.
 * It is a nested map structure as follows:
 *   Map(userContextId => Map(groupId | null => Map(url => count)))
 */
var gOpenTabUrls = new Map();

export const UrlbarOpenTabs = {
  /**
   * Tracks whether the memory tables have been initialized yet. Until this
   * happens tabs are only stored in openTabs and later copied over to the
   * memory table.
   */
  memoryTableInitialized: false,

  /**
   * Return unique urls that are open for given user context id.
   *
   * @param {number|string} userContextId Containers user context id
   * @param {boolean} [isInPrivateWindow] In private browsing window or not
   * @returns {Array} [url, userContextId, groupId | null]
   */
  getOpenTabUrlsForUserContextId(userContextId, isInPrivateWindow = false) {
    // It's fairly common to retrieve the value from an HTML attribute, that
    // means we're getting sometimes a string, sometimes an integer. As we're
    // using this as key of a Map, we must treat it consistently.
    userContextId = parseInt(`${userContextId}`);
    userContextId = Number(
      lazy.UrlbarShared.getUserContextIdForOpenPagesTable(
        userContextId,
        isInPrivateWindow
      )
    );

    let groupEntries = gOpenTabUrls.get(userContextId);
    if (!groupEntries) {
      return [];
    }

    let result = new Set();
    groupEntries.forEach((urls, groupId) => {
      for (let url of urls.keys()) {
        result.add([url, userContextId, groupId]);
      }
    });
    return Array.from(result);
  },

  /**
   * Return unique urls that are open, along with their user context id and group id.
   *
   * @param {boolean} [isInPrivateWindow] Whether it's for a private browsing window
   * @returns {Map} { url => Set([userContextId, groupId]) }
   */
  getOpenTabUrls(isInPrivateWindow = false) {
    let uniqueUrls = new Map();
    if (isInPrivateWindow) {
      let urlInfo = UrlbarOpenTabs.getOpenTabUrlsForUserContextId(
        lazy.UrlbarShared.PRIVATE_USER_CONTEXT_ID,
        true
      );
      for (let [url, contextId, groupId] of urlInfo) {
        uniqueUrls.set(url, new Set([[contextId, groupId]]));
      }
    } else {
      gOpenTabUrls.forEach((groups, userContextId) => {
        if (userContextId == lazy.UrlbarShared.PRIVATE_USER_CONTEXT_ID) {
          return;
        }

        groups.forEach((urls, groupId) => {
          for (let url of urls.keys()) {
            let userContextAndGroupIds = uniqueUrls.get(url);
            if (!userContextAndGroupIds) {
              userContextAndGroupIds = new Set();
              uniqueUrls.set(url, userContextAndGroupIds);
            }
            userContextAndGroupIds.add([userContextId, groupId]);
          }
        });
      });
    }
    return uniqueUrls;
  },

  /**
   * Return urls registered in the memory table.
   * This is mostly for testing purposes.
   *
   * @returns {Promise<{url: string, userContextId: number, groupId: string | null, count: number}[]>}
   */
  async getDatabaseRegisteredOpenTabsForTests() {
    let conn = await PlacesUtils.promiseLargeCacheDBConnection();
    let rows = await conn.execute(
      "SELECT url, userContextId, NULLIF(groupId, '') groupId, open_count" +
        " FROM moz_openpages_temp ORDER BY url, userContextId, groupId"
    );
    return rows.map(r => ({
      url: r.getResultByName("url"),
      userContextId: r.getResultByName("userContextId"),
      tabGroup: r.getResultByName("groupId"),
      count: r.getResultByName("open_count"),
    }));
  },

  /**
   * Copy over cached open tabs to the memory table once the Urlbar
   * connection has been initialized.
   */
  promiseDBPopulated: PlacesUtils.largeCacheDBConnDeferred.promise.then(
    async () => {
      // Must be set before populating.
      UrlbarOpenTabs.memoryTableInitialized = true;
      // Populate the table with the current cached tabs.
      for (let [userContextId, groupEntries] of gOpenTabUrls) {
        for (let [groupId, entries] of groupEntries) {
          for (let [url, count] of entries) {
            await addToMemoryTable(url, userContextId, groupId, count).catch(
              console.error
            );
          }
        }
      }
    }
  ),

  /**
   * Registers a tab as open.
   *
   * @param {string} url Address of the tab
   * @param {number|string} userContextId Containers user context id
   * @param {?string} groupId The id of the group the tab belongs to
   * @param {boolean} isInPrivateWindow In private browsing window or not
   */
  async registerOpenTab(url, userContextId, groupId, isInPrivateWindow) {
    // It's fairly common to retrieve the value from an HTML attribute, that
    // means we're getting sometimes a string, sometimes an integer. As we're
    // using this as key of a Map, we must treat it consistently.
    userContextId = parseInt(`${userContextId}`);
    groupId = groupId ?? null;
    if (!Number.isInteger(userContextId)) {
      lazy.logger.error("Invalid userContextId while registering openTab: ", {
        url,
        userContextId,
        isInPrivateWindow,
      });
      return;
    }
    lazy.logger.info("Registering openTab: ", {
      url,
      userContextId,
      groupId,
      isInPrivateWindow,
    });
    userContextId = Number(
      lazy.UrlbarShared.getUserContextIdForOpenPagesTable(
        userContextId,
        isInPrivateWindow
      )
    );

    let contextEntries = gOpenTabUrls.get(userContextId);
    if (!contextEntries) {
      contextEntries = new Map();
      gOpenTabUrls.set(userContextId, contextEntries);
    }

    let groupEntries = contextEntries.get(groupId);
    if (!groupEntries) {
      groupEntries = new Map();
      contextEntries.set(groupId, groupEntries);
    }

    groupEntries.set(url, (groupEntries.get(url) ?? 0) + 1);
    await addToMemoryTable(url, userContextId, groupId).catch(console.error);
  },

  /**
   * Unregisters a previously registered open tab.
   *
   * @param {string} url Address of the tab
   * @param {number|string} userContextId Containers user context id
   * @param {?string} groupId The id of the group the tab belongs to
   * @param {boolean} isInPrivateWindow In private browsing window or not
   */
  async unregisterOpenTab(url, userContextId, groupId, isInPrivateWindow) {
    // It's fairly common to retrieve the value from an HTML attribute, that
    // means we're getting sometimes a string, sometimes an integer. As we're
    // using this as key of a Map, we must treat it consistently.
    userContextId = parseInt(`${userContextId}`);
    groupId = groupId ?? null;
    lazy.logger.info("Unregistering openTab: ", {
      url,
      userContextId,
      groupId,
      isInPrivateWindow,
    });
    userContextId = Number(
      lazy.UrlbarShared.getUserContextIdForOpenPagesTable(
        userContextId,
        isInPrivateWindow
      )
    );

    let contextEntries = gOpenTabUrls.get(userContextId);
    if (contextEntries) {
      let groupEntries = contextEntries.get(groupId);
      if (groupEntries) {
        let oldCount = groupEntries.get(url);
        if (oldCount == 0) {
          console.error("Tried to unregister a non registered open tab");
          return;
        }
        if (oldCount == 1) {
          groupEntries.delete(url);
          // Note: `groupEntries` might be an empty Map now, though we don't remove it
          // from `gOpenTabUrls` as it's likely to be reused later.
        } else {
          groupEntries.set(url, oldCount - 1);
        }
        await removeFromMemoryTable(url, userContextId, groupId).catch(
          console.error
        );
      }
    }
  },
};

/**
 * Adds an open page to the memory table.
 *
 * @param {string} url Address of the page
 * @param {number} userContextId Containers user context id
 * @param {?string} groupId The id of the group the tab belongs to
 * @param {number} [count] The number of times the page is open
 * @returns {Promise} resolved after the addition.
 */
async function addToMemoryTable(url, userContextId, groupId, count = 1) {
  if (!UrlbarOpenTabs.memoryTableInitialized) {
    return;
  }
  await lazy.ProvidersManager.runInCriticalSection(async () => {
    let conn = await PlacesUtils.promiseLargeCacheDBConnection();
    await conn.executeCached(
      `
      INSERT INTO moz_openpages_temp (url, userContextId, groupId, open_count)
      VALUES ( :url,
               :userContextId,
               IFNULL(:groupId, ''),
               :count
             )
      ON CONFLICT DO UPDATE SET open_count = open_count + 1
    `,
      { url, userContextId, groupId, count }
    );
  });
}

/**
 * Removes an open page from the memory table.
 *
 * @param {string} url Address of the page
 * @param {number} userContextId Containers user context id
 * @param {?string} groupId The id of the group the tab belongs to
 * @returns {Promise} resolved after the removal.
 */
async function removeFromMemoryTable(url, userContextId, groupId) {
  if (!UrlbarOpenTabs.memoryTableInitialized) {
    return;
  }
  await lazy.ProvidersManager.runInCriticalSection(async () => {
    let conn = await PlacesUtils.promiseLargeCacheDBConnection();
    await conn.executeCached(
      `
      UPDATE moz_openpages_temp
      SET open_count = open_count - 1
      WHERE url = :url
        AND userContextId = :userContextId
        AND groupId = IFNULL(:groupId, '')
    `,
      { url, userContextId, groupId }
    );
  });
}
