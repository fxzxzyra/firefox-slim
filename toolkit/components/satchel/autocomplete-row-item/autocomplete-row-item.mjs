/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  html,
  when,
  ifDefined,
} from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";

class AutocompleteRowItem extends MozLitElement {
  static properties = {
    label: { type: String, fluent: true },
    description: { type: String, fluent: true },
    value: { type: String },
    icon: { type: String },
    secondaryAction: { type: Object },
    selected: { type: Boolean, reflect: true },
    pointerselected: { type: Boolean, reflect: true },
    subfocused: { type: Boolean, reflect: true },
  };

  activateSecondaryAction() {
    this.secondaryAction?.action();
  }

  renderSecondaryActionButton() {
    const { label, tooltip } = this.secondaryAction;

    const stopMouseEvents = e => e.stopPropagation();
    const onMouseDown = e => {
      // Letting mousedown run its default action focuses the button, making
      // nsFormFillController close the popup.
      e.preventDefault();
      e.stopPropagation();
    };
    const onClick = e => {
      e.stopPropagation();
      this.activateSecondaryAction();
    };

    return html`<moz-button
      id="secondary-action-button"
      @mousedown=${onMouseDown}
      @mouseup=${stopMouseEvents}
      @click=${onClick}
      type="icon ghost"
      title=${ifDefined(tooltip ?? label)}
      .ariaLabel=${tooltip ? label : null}
      .iconSrc=${"chrome://global/skin/icons/delete.svg"}
      class="secondary-action"
    ></moz-button>`;
  }

  renderLabels() {
    return html`<span class="label">${this.label}</span> ${when(
        this.description,
        () => html`<span class="description">${this.description}</span>`
      )}`;
  }

  render() {
    return html`
      <link
        rel="stylesheet"
        href="chrome://global/content/autocomplete-row-item/autocomplete-row-item.css"
      />
      <div class="row-item">
        ${when(
          this.icon,
          () => html`<img role="presentation" class="icon" src=${this.icon} />`
        )}
        <div class="labels-container">${this.renderLabels()}</div>
        ${when(this.secondaryAction, () => this.renderSecondaryActionButton())}
      </div>
    `;
  }
}

customElements.define("autocomplete-row-item", AutocompleteRowItem);
