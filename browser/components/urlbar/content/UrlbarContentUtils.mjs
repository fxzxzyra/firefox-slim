/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * @import {URIFixupPrimitives} from "chrome://browser/content/urlbar/UrlbarShared.mjs"
 */

/**
 * @typedef {object} ContainerInfo
 *   A container, in the form a menu needs to offer it.
 *
 * @property {number} userContextId
 *   The container's user context id.
 * @property {?string} name
 *   The container's name, null for one of the default containers.
 * @property {?string} l10nId
 *   The l10n id of a default container's name, null for a user-created one.
 * @property {?string} iconURL
 *   The container's icon, null if its icon isn't a known one.
 * @property {?string} colorCode
 *   The container's color as a CSS color, null if its color isn't a known one.
 */

let platform;

/**
 * Browser services used by the address-bar input and view.
 */
export class UrlbarContentUtils {
  /**
   * The platform, as `AppConstants.platform` names it.
   *
   * @returns {string}
   *   The platform, e.g. "macosx", "win" or "linux".
   */
  static getPlatform() {
    if (platform) {
      return platform;
    }
    platform = ChromeUtils.importESModule(
      "resource://gre/modules/AppConstants.sys.mjs"
    ).AppConstants.platform;
    return platform;
  }

  /**
   * Whether a window is private.
   *
   * @param {Window} win
   *   The window to check.
   * @returns {boolean}
   */
  static isWindowPrivate(win) {
    return ChromeUtils.importESModule(
      "resource://gre/modules/PrivateBrowsingUtils.sys.mjs"
    ).PrivateBrowsingUtils.isWindowPrivate(win);
  }

  /**
   * A URL's display spec: the IDN-safe Unicode form the URL parser can't produce.
   *
   * @param {string} url
   *   The URL to parse.
   * @returns {string|null}
   *   The display spec, or null if the URL can't be parsed.
   */
  static getDisplaySpec(url) {
    try {
      return Services.io.newURI(url).displaySpec;
    } catch (ex) {
      return null;
    }
  }

  /**
   * Unwraps an about:reader URL.
   *
   * @param {string} url
   * @returns {string|null}
   *   The display spec, or null if `url` isn't a well-formed about:reader URL.
   */
  static getReaderOriginalDisplaySpec(url) {
    let uri = ChromeUtils.importESModule(
      "moz-src:///toolkit/components/reader/ReaderMode.sys.mjs"
    ).ReaderMode.getOriginalUrlObjectForDisplay(url);
    return uri ? uri.displaySpec : null;
  }

  /**
   * Unescapes a URI's percent-encoding for display, applying the spoofing
   * protections `decodeURIComponent` doesn't.
   *
   * @param {string} uri
   *   The URI fragment to unescape.
   * @returns {string}
   */
  static unEscapeURIForUI(uri) {
    return Services.textToSubURI.unEscapeURIForUI(uri);
  }

  /**
   * The SUMO URL for a support topic.
   *
   * @param {string} topic
   *   The support page slug to append to the SUMO base URL.
   * @returns {string}
   */
  static getSupportUrl(topic) {
    return Services.urlFormatter.formatURLPref("app.support.baseURL") + topic;
  }

  /**
   * URI fixup primitives for a string, so a caller never holds an
   * `nsIURIFixupInfo`.
   *
   * @param {string} searchString
   *   The string to fix up.
   * @param {boolean} isPrivate
   *   Whether the fixup runs for a private context.
   * @returns {URIFixupPrimitives|null}
   *   The primitives, or null if fixup threw.
   */
  static getFixupPrimitives(searchString, isPrivate) {
    return ChromeUtils.importESModule(
      "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs"
    ).UrlbarUtils.getFixupPrimitives(searchString, isPrivate);
  }

  /**
   * Retrieves clipboard data as text.
   *
   * @param {number} threshold
   *   The approximate byte size past which the clipboard is left unread. The
   *   count is platform-dependent; see `nsIClipboard.getDataIfSmallerThan`.
   * @param {Window} win
   *   The chrome window reading the clipboard.
   * @returns {Promise<?string>}
   *   The text, or null if it exceeds the threshold or can't be read.
   */
  static getClipboardTextIfSmallerThan(threshold, win) {
    return ChromeUtils.importESModule(
      "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs"
    ).UrlbarUtils.getClipboardTextIfSmallerThan(threshold, win);
  }

  /**
   * Whether a string reads right-to-left.
   *
   * @param {string} value
   *   The text to check.
   * @param {Window} win
   *   The browser window.
   * @returns {boolean}
   */
  static isTextDirectionRTL(value, win) {
    return (
      win.windowUtils.getDirectionFromText(value) ==
      win.windowUtils.DIRECTION_RTL
    );
  }

  /**
   * Where an event says a link should be opened.
   *
   * @param {Event} event
   *   The event that triggered the opening.
   * @returns {"current" | "tabshifted" | "tab" | "save" | "window"}
   */
  static whereToOpenLink(event) {
    return ChromeUtils.importESModule(
      "resource://gre/modules/BrowserUtils.sys.mjs"
    ).BrowserUtils.whereToOpenLink(event, false, false);
  }

  /**
   * Whether a pick opened with the given `where` will load in the background.
   *
   * @param {string} where
   *   Where the pick will open, as returned by `whereToOpenLink`.
   * @param {object} params
   *   The params that will be passed to `openLinkIn`.
   * @returns {boolean}
   */
  static willLoadInBackground(where, params) {
    return ChromeUtils.importESModule(
      "resource://gre/modules/BrowserUtils.sys.mjs"
    ).BrowserUtils.willLoadInBackground(where, params);
  }

  /**
   * The public containers, in display order.
   *
   * @returns {Promise<ContainerInfo[]>}
   */
  static getContainers() {
    let { ContextualIdentityService } = ChromeUtils.importESModule(
      "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs"
    );
    return Promise.resolve(
      ContextualIdentityService.getPublicIdentities().map(identity => ({
        userContextId: identity.userContextId,
        name: ContextualIdentityService.getUserContextLabel(
          identity.userContextId
        ),
        iconURL: ContextualIdentityService.getContainerIconURL(identity.icon),
        colorCode: ContextualIdentityService.getContainerColorCode(
          identity.color
        ),
      }))
    );
  }
}
