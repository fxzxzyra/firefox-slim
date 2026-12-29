/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  NewTabUtils: "resource://gre/modules/NewTabUtils.sys.mjs",
  SEARCH_SHORTCUTS_ENABLED_PREF:
    "moz-src:///toolkit/components/search/SearchShortcuts.sys.mjs",
  getSearchProvider:
    "moz-src:///toolkit/components/search/SearchShortcuts.sys.mjs",
});

this.topSites = class extends ExtensionAPI {
  getAPI() {
    return {
      topSites: {
        get: async function (options) {
          let links = await NewTabUtils.placesProvider.getTopFrecentSites({
            ignoreBlocked: options.includeBlocked,
            onePerDomain: options.onePerDomain,
            numItems: options.limit,
            includeFavicon: options.includeFavicon,
          });

          if (options.includePinned) {
            // Unpinning leaves empty slots. Keep the original positions and
            // load icons on copies so the cached pins stay unchanged.
            const keyFor = options.onePerDomain
              ? url => NewTabUtils.extractSite(url) || url
              : url => url;
            const pinnedKeys = new Set();
            let pinnedLinks = [];
            const pins = NewTabUtils.pinnedLinks.links;
            for (const [index, link] of pins.entries()) {
              if (
                !link ||
                (link.searchTopSite && !options.includeSearchShortcuts)
              ) {
                continue;
              }
              const key = keyFor(link.url);
              if (!pinnedKeys.has(key)) {
                pinnedKeys.add(key);
                pinnedLinks.push({ ...link, index });
              }
            }
            links = links.filter(link => !pinnedKeys.has(keyFor(link.url)));
            if (options.includeFavicon) {
              pinnedLinks = NewTabUtils.placesProvider._faviconBytesToDataURI(
                await NewTabUtils.placesProvider._addFavicons(pinnedLinks)
              );
            }
            for (const pinnedLink of pinnedLinks) {
              links.splice(pinnedLink.index, 0, pinnedLink);
            }
          }

          // Convert links to search shortcuts, if necessary.
          if (
            options.includeSearchShortcuts &&
            Services.prefs.getBoolPref(SEARCH_SHORTCUTS_ENABLED_PREF, false)
          ) {
            // Pinned shortcuts are already returned as searchTopSite links,
            // with a proper label and url. But certain non-pinned links may
            // also be promoted to search shortcuts; here we convert them.
            links = links.map(link => {
              let searchProvider = getSearchProvider(
                NewTabUtils.shortURL(link)
              );
              if (searchProvider) {
                link.searchTopSite = true;
                link.label = searchProvider.keyword;
                link.url = searchProvider.url;
              }
              return link;
            });
          }

          // Because we may have added links, we must crop again.
          if (typeof options.limit == "number") {
            links = links.slice(0, options.limit);
          }

          return links.map(link => ({
            type: link.searchTopSite ? "search" : "url",
            url: link.url,
            // Pinned links can have a custom label. Search shortcuts can use
            // their hostname instead of a page title.
            title: link.label || link.title || link.hostname || "",
            favicon: options.includeFavicon ? link.favicon || null : null,
          }));
        },
      },
    };
  }
};
