/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  html,
  nothing,
  styleMap,
} from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";
import {
  DEFAULT_THEME_PREVIEW_NOVA_URL,
  getScreenshotForAddon,
} from "../aboutaddons-utils.mjs";

export class ThemePreview extends MozLitElement {
  static properties = {
    addon: { type: Object },
  };

  #colorSchemeMediaQuery = window.matchMedia("(-moz-system-dark-theme)");
  #onColorSchemeChange = () => this.requestUpdate();

  createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    this.#colorSchemeMediaQuery.addEventListener(
      "change",
      this.#onColorSchemeChange
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#colorSchemeMediaQuery.removeEventListener(
      "change",
      this.#onColorSchemeChange
    );
  }

  render() {
    if (this.addon?.type !== "theme") {
      return nothing;
    }

    const screenshot = getScreenshotForAddon(this.addon);
    if (!screenshot.url) {
      return nothing;
    }
    if (screenshot.url === DEFAULT_THEME_PREVIEW_NOVA_URL) {
      const rtlFlipParam = "param(--rtl-flip, var(--theme-preview-rtl-flip))";
      screenshot.linkParameters = screenshot.linkParameters
        ? `${screenshot.linkParameters}, ${rtlFlipParam}`
        : rtlFlipParam;
    }
    return html`<img
      class="card-heading-image"
      role="presentation"
      src=${screenshot.url}
      style=${styleMap({
        colorScheme: screenshot.colorScheme,
        linkParameters: screenshot.linkParameters,
      })}
    />`;
  }
}
customElements.define("theme-preview", ThemePreview);
