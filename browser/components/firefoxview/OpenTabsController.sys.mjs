/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService:
    "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
});

export class OpenTabsController {
  #getIndicatorsForTab(tab, containerObj) {
    let tabIndicators = [];
    if (tab.pinned) {
      tabIndicators.push("pinned");
    }
    if (containerObj) {
      tabIndicators.push("container");
    }
    if (
      tab.hasAttribute("attention") ||
      (tab.pinned && tab.hasAttribute("titlechanged"))
    ) {
      tabIndicators.push("attention");
    }
    if (tab.hasAttribute("muted")) {
      tabIndicators.push("muted");
    } else if (tab.hasAttribute("soundplaying")) {
      tabIndicators.push("soundplaying");
    }

    return tabIndicators;
  }

  /**
   * Gets the primary l10n id for a tab when normalizing for fxview-tab-list
   *
   * @param {boolean} isRecentBrowsing
   *   Whether the tabs are going to be displayed on the Recent Browsing page or not
   * @param {string[]} tabIndicators
   *   Array of tab indicators for the given tab
   * @returns {string}
   *  L10n ID string
   */
  getPrimaryL10nId(isRecentBrowsing, tabIndicators) {
    if (isRecentBrowsing) {
      return null;
    }
    const bookmarked = tabIndicators.includes("bookmark");
    if (tabIndicators.includes("pinned")) {
      return bookmarked
        ? "firefoxview-opentabs-bookmarked-pinned-tab"
        : "firefoxview-opentabs-pinned-tab";
    }
    return bookmarked ? "firefoxview-opentabs-bookmarked-tab" : null;
  }

  /**
   * Convert a list of tabs into the format expected by the fxview-tab-list
   * component.
   *
   * @param {MozTabbrowserTab[]} tabs
   *   Tabs to format.
   * @param {boolean} isRecentBrowsing
   *   Whether the tabs are going to be displayed on the Recent Browsing page or not
   * @returns {object[]}
   *   Formatted objects.
   */
  getTabListItems(tabs, isRecentBrowsing) {
    const visibleTabs = tabs.filter(tab => !tab.closing && !tab.hidden);
    return visibleTabs.map(tab => {
      const userContextId = tab.getAttribute("usercontextid");
      const containerObj = userContextId
        ? lazy.ContextualIdentityService.getPublicIdentityFromId(userContextId)
        : null;
      const indicators = this.#getIndicatorsForTab(tab, containerObj);
      const url = tab.linkedBrowser?.currentURI?.spec || "";
      const showActions = isRecentBrowsing || !tab.pinned;
      const actionArgs = showActions
        ? JSON.stringify({ tabTitle: tab.label })
        : null;
      return {
        containerObj,
        indicators,
        icon: tab.getAttribute("image"),
        primaryL10nId: this.getPrimaryL10nId(isRecentBrowsing, indicators),
        primaryL10nArgs: JSON.stringify({ tabTitle: tab.label, url }),
        secondaryL10nId: showActions
          ? "fxviewtabrow-options-menu-button"
          : null,
        secondaryL10nArgs: actionArgs,
        tertiaryL10nId: showActions ? "fxviewtabrow-close-tab-button" : null,
        tertiaryL10nArgs: actionArgs,
        tabElement: tab,
        time: tab.lastSeenActive,
        title: tab.label,
        url,
      };
    });
  }
}
