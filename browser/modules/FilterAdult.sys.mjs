/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";
import { FilterAdultComponent } from "moz-src:///toolkit/components/uniffi-bindgen-gecko-js/components/generated/RustFilterAdult.sys.mjs";

const lazy = {};

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "gFilterAdultEnabled",
  "browser.places.filterAdult",
  true
);

ChromeUtils.defineLazyGetter(lazy, "component", () =>
  FilterAdultComponent.init()
);

function hasAdultDomain(url) {
  try {
    const uri = Services.io.newURI(url);
    const domain = Services.eTLD.getBaseDomain(uri);
    return lazy.component.contains(domain);
  } catch (ex) {
    return false;
  }
}

export const FilterAdult = {
  /**
   * Filter out any link objects that have a url with an adult base domain.
   *
   * @param {object[]} links
   *   An array of links to test.
   * @returns {object[]}
   *   A filtered array without adult links.
   */
  filter(links) {
    return lazy.gFilterAdultEnabled
      ? links.filter(({ url }) => !hasAdultDomain(url))
      : links;
  },

  /**
   * Determine if the supplied url is an adult url or not.
   *
   * @param {string} url
   *   The url to test.
   * @returns {boolean}
   *   True if it is an adult url.
   */
  isAdultUrl(url) {
    return lazy.gFilterAdultEnabled && hasAdultDomain(url);
  },
};
