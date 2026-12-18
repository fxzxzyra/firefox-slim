/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Determines whether a given value is a fluent id or plain text and adds it to an element
 *
 * @param {Array<[HTMLElement, string]>} items An array of [element, value] where value is
 *                                       a fluent id starting with "fluent:" or plain text
 */
document.addEventListener("DOMContentLoaded", function () {
  if (!RPMIsWindowPrivate()) {
    document.documentElement.classList.remove("private");
    document.documentElement.classList.add("normal");
    document
      .getElementById("startPrivateBrowsing")
      .addEventListener("click", function () {
        RPMSendAsyncMessage("OpenPrivateWindow");
      });
    return;
  }

  // The default info content is already in the markup, but we need to use JS to
  // set up the learn more link, since it's dynamically generated.
  const linkEl = document.getElementById("private-browsing-myths");
  linkEl.setAttribute(
    "href",
    RPMGetFormatURLPref("app.support.baseURL") + "private-browsing-myths"
  );

  const isNovaEnabled = RPMGetBoolPref("browser.nova.enabled", false);
  const isPrivateWindowRedesignEnabled =
    window.PrivateBrowsingRedesignEnabled?.();

  // privateWindowRedesign requires Nova to be enabled
  if (isPrivateWindowRedesignEnabled && isNovaEnabled) {
    // For privateWindowRedesign: use custom subheader and hide info-body
    document.getElementById("info-title").hidden = true;
    const subheader = document.querySelector(".nova-subheader");
    if (subheader) {
      document.l10n.setAttributes(
        subheader,
        "about-private-browsing-private-window-redesign-subheader"
      );
    }
    document.getElementById("info-body").hidden = true;
    document.getElementById("private-browsing-myths").hidden = true;
  } else if (isNovaEnabled) {
    // For nova.enabled only: use nova strings
    document.getElementById("info-title").hidden = true;
    document.l10n.setAttributes(
      document.getElementById("info-body"),
      "about-private-browsing-nova-info-body"
    );
    document.l10n.setAttributes(
      document.getElementById("private-browsing-myths"),
      "about-private-browsing-nova-info-link"
    );
  }

  // Redesign experiment: swap the static mask for the animated intro, played
  // once per profile (seen-once flag persisted via RPMSetPref) and skipped
  // under reduced motion.
  if (RPMGetBoolPref("browser.privateWindowRedesign.enabled", false)) {
    const maskIntro = document.getElementById(
      "about-private-browsing-mask-intro"
    );
    window.PrivateBrowsingRedesignExposure();

    const staticLogo = document.getElementById("about-private-browsing-logo");
    staticLogo.hidden = true;
    maskIntro.hidden = false;

    const alreadyShown = RPMGetBoolPref(
      "browser.privatebrowsing.introAnimationShown",
      false
    );
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!alreadyShown && !reduceMotion) {
      maskIntro.play = true;
      document.documentElement.classList.add("intro-playing");
      window.PrivateBrowsingRecordIntroAnimation();
      RPMSetPref("browser.privatebrowsing.introAnimationShown", true);
    }
  }

  // We don't do this setup until now, because we don't want to record any impressions until we're
  // sure we're actually running a private window, not just about:privatebrowsing in a normal window.

  // Set up the private search banner.
  const privateSearchBanner = document.getElementById("search-banner");

  RPMSendQuery("ShouldShowSearchBanner", {}).then(engineName => {
    if (engineName) {
      document.l10n.setAttributes(
        document.getElementById("about-private-browsing-search-banner-title"),
        "about-private-browsing-search-banner-title",
        { engineName }
      );
      privateSearchBanner.removeAttribute("hidden");
      document.body.classList.add("showBanner");
    }

    // We set this attribute so that tests know when we are done.
    document.documentElement.setAttribute("SearchBannerInitialized", true);
  });

  function hideSearchBanner() {
    privateSearchBanner.hidden = true;
    document.body.classList.remove("showBanner");
    RPMSendAsyncMessage("SearchBannerDismissed");
  }

  document
    .getElementById("search-banner-close-button")
    .addEventListener("click", () => {
      hideSearchBanner();
    });

  let openSearchOptions = document.getElementById(
    "about-private-browsing-search-banner-description"
  );
  let openSearchOptionsEvtHandler = evt => {
    if (
      evt.target.id == "open-search-options-link" &&
      (evt.keyCode == evt.DOM_VK_RETURN || evt.type == "click")
    ) {
      RPMSendAsyncMessage("OpenSearchPreferences");
      hideSearchBanner();
    }
  };
  openSearchOptions.addEventListener("click", openSearchOptionsEvtHandler);
  openSearchOptions.addEventListener("keypress", openSearchOptionsEvtHandler);
});
