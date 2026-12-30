/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html } from "../vendor/lit.all.mjs";
import "../moz-card/moz-card.mjs";
import "./moz-button-group.mjs";

export default {
  title: "UI Widgets/Button Group",
  component: "moz-button-group",
  parameters: {
    status: "stable",
    fluent: `
moz-button-group-p = The button group is below. Card for emphasis.
moz-button-group-ok = OK
moz-button-group-cancel = Cancel
    `,
  },
};

export const Default = () => html`
  <moz-card type="default" style="max-width: 400px">
    <p data-l10n-id="moz-button-group-p"></p>
    <moz-button-group>
      <moz-button
        type="primary"
        data-l10n-id="moz-button-group-ok"
      ></moz-button>
      <moz-button data-l10n-id="moz-button-group-cancel"></moz-button>
    </moz-button-group>
  </moz-card>
`;
