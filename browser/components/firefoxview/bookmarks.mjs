/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html } from "chrome://global/content/vendor/lit.all.mjs";
import { ViewPage } from "./viewpage.mjs";

class ViewBookmarks extends ViewPage {
  static properties = {
    loaded: { type: Boolean },
  };

  #updateHistoryVisibility = () => {
    this.bookmarksWindow?.document
      .querySelector("bookmarks-tree")
      ?.setHistoryUpdatesPaused?.(this.paused);
  };

  viewVisibleCallback() {
    this.#updateHistoryVisibility();
  }

  viewHiddenCallback() {
    this.#updateHistoryVisibility();
  }

  get bookmarksWindow() {
    return this.renderRoot.querySelector("iframe")?.contentWindow;
  }

  get searchTextbox() {
    return this.bookmarksWindow?.document.querySelector("bookmarks-tree")
      ?.searchInput;
  }

  async getTree() {
    await this.updateComplete;
    const frame = this.renderRoot.querySelector("iframe");
    if (!frame.contentDocument?.querySelector("bookmarks-tree")) {
      await new Promise(resolve =>
        frame.addEventListener("load", resolve, { once: true })
      );
    }
    const tree = frame.contentDocument.querySelector("bookmarks-tree");
    await tree.ready;
    await tree.updateComplete;
    return tree;
  }

  enter() {
    this.loaded = true;
    super.enter();
  }

  render() {
    if (!this.loaded) {
      return null;
    }
    return html`
      <link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/management.css"
      />
      <h1 data-l10n-id="firefoxview-bookmarks-nav"></h1>
      <iframe
        @load=${this.#updateHistoryVisibility}
        src="chrome://browser/content/firefoxview/bookmarks-tree.html"
        data-l10n-id="firefoxview-bookmarks-frame"
      ></iframe>
    `;
  }
}

customElements.define("view-bookmarks", ViewBookmarks);
