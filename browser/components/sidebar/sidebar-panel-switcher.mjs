/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { MozLitElement } from "chrome://global/content/lit-utils.mjs";
import { html } from "chrome://global/content/vendor/lit.all.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://global/content/elements/panel-list.mjs";

/**
 * A dropdown that switches between sidebar panels. Used by panels in
 * horizontal-tabs "hide-launcher" mode, where there is no launcher to switch
 * panels with. The element shows the current panel's name and, on click, lists
 * the other panels to switch to. It hides itself (via CSS) outside that mode.
 * The shared panel header supplies the active panel ID and label.
 */
export class SidebarPanelSwitcher extends MozLitElement {
  static properties = {
    view: { type: String },
    label: { state: true },
    items: { state: true },
    open: { state: true },
  };

  static queries = {
    button: ".switcher-button",
    panelItems: { all: "panel-item" },
    panelList: "panel-list",
  };

  constructor() {
    super();
    this.label = "";
    this.items = [];
    this.open = false;
  }

  #opening = null;

  disconnectedCallback() {
    this.hide();
    super.disconnectedCallback();
  }

  hide() {
    this.#opening = null;
    const panel = this.shadowRoot && this.panelList;
    if (panel?.open) {
      panel.hide(null, { force: true });
    }
  }

  async #onButtonClick(e) {
    if (this.panelList.open || this.#opening) {
      this.hide();
      return;
    }
    const opening = window.SidebarController.getSwitcherItems();
    this.#opening = opening;
    try {
      const items = await opening;
      if (this.#opening !== opening || !this.isConnected) {
        return;
      }
      this.items = items;
      await this.updateComplete;
      if (this.#opening === opening && this.isConnected) {
        this.panelList.show(e);
      }
    } finally {
      if (this.#opening === opening) {
        this.#opening = null;
      }
    }
  }

  #onItemClick(view) {
    if (view !== this.view) {
      window.SidebarController.show(view);
    }
  }

  render() {
    return html`
      <link rel="stylesheet" href="chrome://browser/content/sidebar/sidebar-panel-switcher.css"></link>
      <button
        class="switcher-button"
        aria-haspopup="menu"
        aria-expanded=${this.open}
        @click=${this.#onButtonClick}
      >
        <span class="switcher-label text-truncated-ellipsis">${this.label}</span>
        <img
          class="switcher-arrow"
          src="chrome://global/skin/icons/arrow-down-12.svg"
          role="presentation"
        />
      </button>
      <panel-list
        @shown=${() => (this.open = true)}
        @hidden=${() => (this.open = false)}
      >
        ${this.items.map(
          item => html`
            <panel-item
              type="checkbox"
              ?checked=${item.view === this.view}
              @click=${() => this.#onItemClick(item.view)}
            >
              ${item.label}
            </panel-item>
          `
        )}
      </panel-list>
    `;
  }
}
customElements.define("sidebar-panel-switcher", SidebarPanelSwitcher);
