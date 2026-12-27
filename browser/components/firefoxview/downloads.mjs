/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html } from "chrome://global/content/vendor/lit.all.mjs";
import { ViewPage } from "./viewpage.mjs";

class ViewDownloads extends ViewPage {
  static properties = {
    loaded: { type: Boolean },
  };

  get downloadsWindow() {
    return this.renderRoot.querySelector("iframe")?.contentWindow;
  }

  get searchTextbox() {
    return this.downloadsWindow?.document.getElementById("downloadsSearch");
  }

  enter() {
    this.loaded = true;
    super.enter();
  }

  viewVisibleCallback() {
    this.downloadsWindow?.ContentAreaDownloadsView?.setOwnerVisible(true);
  }

  viewHiddenCallback() {
    this.downloadsWindow?.ContentAreaDownloadsView?.setOwnerVisible(false);
  }

  disconnectedCallback() {
    this.viewHiddenCallback();
    super.disconnectedCallback();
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
      <h1 data-l10n-id="firefoxview-downloads-nav"></h1>
      <iframe
        src="chrome://browser/content/downloads/contentAreaDownloadsView.xhtml"
        data-l10n-id="downloads-window"
        @load=${() =>
          this.downloadsWindow.ContentAreaDownloadsView.setOwnerVisible(
            this.isVisible
          )}
      ></iframe>
    `;
  }
}

customElements.define("view-downloads", ViewDownloads);
