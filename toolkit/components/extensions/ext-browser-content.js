/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

ChromeUtils.defineESModuleGetters(this, {
  ExtensionCommon: "resource://gre/modules/ExtensionCommon.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

// Minimum time between inline options height updates.
const INLINE_OPTIONS_RESIZE_TIMEOUT = 100;

const BrowserListener = {
  init({ allowScriptsToClose, stylesheets, isInline }) {
    this.stylesheets = stylesheets || [];
    this.isInline = isInline;

    if (allowScriptsToClose) {
      content.windowUtils.allowScriptsToClose();
    }

    addEventListener("load", this, true);
    addEventListener("DOMWindowCreated", this, true);
    addEventListener("DOMContentLoaded", this, true);
    if (this.isInline) {
      addEventListener("MozScrolledAreaChanged", this, true);
    }
  },

  destroy() {
    removeEventListener("load", this, true);
    removeEventListener("DOMWindowCreated", this, true);
    removeEventListener("DOMContentLoaded", this, true);
    removeEventListener("MozScrolledAreaChanged", this, true);
  },

  receiveMessage({ name, data }) {
    if (name === "Extension:InitBrowser") {
      this.init(data);
    } else if (name === "Extension:GrabFocus") {
      content.window.requestAnimationFrame(() => {
        Services.focus.focusedWindow = content.window;
      });
    }
  },

  loadStylesheets() {
    let { windowUtils } = content;

    for (let url of this.stylesheets) {
      windowUtils.addSheet(
        ExtensionCommon.stylesheetMap.get(url),
        windowUtils.AUTHOR_SHEET
      );
    }
  },

  handleEvent(event) {
    switch (event.type) {
      case "DOMWindowCreated":
        if (event.target === content.document) {
          this.loadStylesheets();
        }
        break;

      case "DOMContentLoaded":
        if (event.target === content.document) {
          sendAsyncMessage("Extension:BrowserContentLoaded", {
            url: content.location.href,
          });

          if (this.isInline) {
            this.updateInlineOptionsHeight(true);
          }
        }
        break;

      case "load":
        if (event.target.contentWindow === content) {
          // For about:addons inline <browser>s, we currently receive a load
          // event on the <browser> element, but no load or DOMContentLoaded
          // events from the content window.

          // Inline browsers don't receive the "DOMWindowCreated" event, so this
          // is a workaround to load the stylesheets.
          if (this.isInline) {
            this.loadStylesheets();
          }
          sendAsyncMessage("Extension:BrowserContentLoaded", {
            url: content.location.href,
          });
        } else if (event.target !== content.document) {
          break;
        }

        if (!this.isInline) {
          break;
        }

        // We use a capturing listener, so we get this event earlier than any
        // load listeners in the content page. Resizing after a timeout ensures
        // that we calculate the size after the entire event cycle has completed
        // (unless someone spins the event loop, anyway), and hopefully after
        // the content has made any modifications.
        Promise.resolve().then(() => {
          this.updateInlineOptionsHeight(true);
        });

        // Keep inline options height in sync when the content shrinks.
        new content.MutationObserver(
          this.updateInlineOptionsHeight.bind(this)
        ).observe(content.document.documentElement, {
          attributes: true,
          characterData: true,
          childList: true,
          subtree: true,
        });
        break;

      case "MozScrolledAreaChanged":
        this.updateInlineOptionsHeight();
        break;
    }
  },

  // Update the inline options browser height immediately and after layout settles.
  updateInlineOptionsHeight(ignoreThrottling = false) {
    if (ignoreThrottling && this.resizeTimeout) {
      clearTimeout(this.resizeTimeout);
      this.resizeTimeout = null;
    }

    if (this.resizeTimeout == null) {
      this.resizeTimeout = setTimeout(() => {
        try {
          if (content) {
            this._updateInlineOptionsHeight();
          }
        } finally {
          this.resizeTimeout = null;
        }
      }, INLINE_OPTIONS_RESIZE_TIMEOUT);

      this._updateInlineOptionsHeight();
    }
  },

  _updateInlineOptionsHeight() {
    const doc = content.document;
    let body = doc.body;
    if (!body || doc.compatMode === "BackCompat") {
      // In quirks mode the root element provides the scroll geometry.
      body = doc.documentElement;
    }

    // Include offsets between the scroll area and the document's outer height.
    const getHeight = elem => elem.getBoundingClientRect().height;
    let bodyPadding = getHeight(doc.documentElement) - getHeight(body);
    if (body !== doc.documentElement) {
      const bs = content.getComputedStyle(body);
      const ds = content.getComputedStyle(doc.documentElement);
      const padding =
        parseFloat(bs.marginTop) +
        parseFloat(bs.marginBottom) +
        parseFloat(ds.marginTop) +
        parseFloat(ds.marginBottom) +
        parseFloat(ds.paddingTop) +
        parseFloat(ds.paddingBottom);
      bodyPadding = Math.min(padding, bodyPadding);
    }

    const height = Math.ceil(
      (body.scrollHeight + bodyPadding) * content.browsingContext.fullZoom
    );
    sendAsyncMessage("Extension:InlineOptionsHeightChanged", { height });
  },
};

addMessageListener("Extension:InitBrowser", BrowserListener);
addMessageListener("Extension:GrabFocus", BrowserListener);

// This is a temporary hack to prevent regressions (bug 1471327).
void content;
