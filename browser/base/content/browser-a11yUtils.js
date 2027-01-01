/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Utility functions for UI accessibility.
 */

var A11yUtils = {
  /**
   * Announce a message to the user.
   * This should only be used when something happens that is important to the
   * user and will be noticed visually, but is not related to the focused
   * control and is not a pop-up such as a doorhanger.
   * This must be used with caution, as it can create unwanted verbosity and
   * can thus hinder rather than help users if used incorrectly.
   * Please only use this after consultation with the Mozilla accessibility
   * team.
   *
   * @param {string} message The localized message to announce.
   */
  announce(message) {
    // Gecko needs an insertion to trigger an alert, even for repeated messages.
    let label = document.createElement("label");
    label.setAttribute("aria-label", message);
    document.getElementById("a11y-announcement").replaceChildren(label);
  },
};
