/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Debounce time in milliseconds - this should be long enough to account for
// sync script tags that could appear between desired meta tags
const TIMEOUT_DELAY = 1000;

const ACCEPTED_PROTOCOLS = new Set(["http:", "https:"]);

// Possible description tags, listed in order from least favourable to most favourable
const DESCRIPTION_RULES = [
  "twitter:description",
  "description",
  "og:description",
];

// Possible image tags, listed in order from least favourable to most favourable
const PREVIEW_IMAGE_RULES = [
  "thumbnail",
  "twitter:image",
  "og:image",
  "og:image:url",
  "og:image:secure_url",
];

/**
 * Ensure that the preview image URL is safe and valid before storing
 *
 * @param {URL} aURL
 *          A URL object that needs to be checked for valid principal and protocol
 *
 * @returns {boolean} true if the preview URL is safe and can be stored, false otherwise
 */
function checkLoadURIStr(aURL) {
  if (!ACCEPTED_PROTOCOLS.has(aURL.protocol)) {
    return false;
  }
  try {
    let ssm = Services.scriptSecurityManager;
    let principal = ssm.createNullPrincipal({});
    ssm.checkLoadURIStrWithPrincipal(
      principal,
      aURL.href,
      ssm.DISALLOW_INHERIT_PRINCIPAL
    );
  } catch (e) {
    return false;
  }
  return true;
}

// Coalesce metadata by page URL before notifying the parent.
export class ContentMetaChild extends JSWindowActorChild {
  #pending = new Map();
  #lastSent = null;

  didDestroy() {
    for (const entry of this.#pending.values()) {
      entry.timer.cancel();
    }
    this.#pending.clear();
    this.#lastSent = null;
  }

  handleEvent(event) {
    if (event.type == "DOMContentLoaded") {
      for (const tag of this.contentWindow.document.querySelectorAll("meta")) {
        this.#onMetaTag(tag);
      }
    } else if (event.type == "DOMMetaAdded") {
      this.#onMetaTag(event.originalTarget);
    }
  }

  #onMetaTag(metaTag) {
    if (metaTag?.ownerDocument !== this.contentWindow.document) {
      return;
    }

    const content = metaTag.getAttributeNS(null, "content");
    if (!content) {
      return;
    }

    const tag = metaTag.name || metaTag.getAttributeNS(null, "property");
    const url = this.contentWindow.document.documentURI;
    const entry = this.#pending.get(url) ?? {
      description: null,
      descriptionRank: -1,
      previewImageURL: null,
      imageRank: -1,
    };
    const descriptionRank = DESCRIPTION_RULES.indexOf(tag);
    const imageRank = PREVIEW_IMAGE_RULES.indexOf(tag);
    if (descriptionRank > entry.descriptionRank) {
      entry.description = content;
      entry.descriptionRank = descriptionRank;
    } else if (imageRank > entry.imageRank) {
      const image = URL.parse(content, url);
      if (!image || !checkLoadURIStr(image)) {
        return;
      }
      entry.previewImageURL = image.href;
      entry.imageRank = imageRank;
    } else {
      return;
    }

    if (!entry.timer) {
      entry.timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
      this.#pending.set(url, entry);
    }
    entry.timer.initWithCallback(
      () => {
        this.#pending.delete(url);
        if (this.manager && !this.manager.isClosed) {
          // Places treats null as an explicit request to clear a field.
          let previous = this.#lastSent?.url == url ? this.#lastSent : null;
          let description = entry.description ?? previous?.description ?? null;
          let previewImageURL =
            entry.previewImageURL ?? previous?.previewImageURL ?? null;
          this.#lastSent = { url, description, previewImageURL };
          this.sendAsyncMessage("Meta:SetPageInfo", {
            description,
            previewImageURL,
          });
        }
      },
      TIMEOUT_DELAY,
      Ci.nsITimer.TYPE_ONE_SHOT
    );
  }
}
