/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * @import { ReactiveController } from "chrome://global/content/vendor/lit.all.mjs";
 * @import { ThemePicker, ThemechangeEventDetail } from "./theme-picker.mjs";
 */

const DEFAULT_THEME_ID = "default-theme@mozilla.org";
const SAMPLE_THEMES = [
  { id: DEFAULT_THEME_ID, name: "Default", themePickerColors: null },
  {
    id: "sample-theme@example.com",
    name: "Sample theme",
    themePickerColors: null,
  },
];

/**
 * @implements {ReactiveController}
 */
export class ThemePickerStorybookController {
  /**
   * @param {ThemePicker} host
   */
  constructor(host) {
    this.host = host;
    this.host.addController(this);
    this.host.addEventListener(
      "themechange",
      /** @param {{ detail: ThemechangeEventDetail }} e */
      e => {
        switch (e.detail.property) {
          case "appearance":
            this.host.appearance = String(e.detail.value);
            break;
          case "theme":
            this.host.activeThemeId = String(e.detail.value);
            break;
          case "nativeTheme":
            this.host.nativeTheme = Boolean(e.detail.value);
            break;
        }
      }
    );
  }

  updateThemes() {
    this.host.themes = SAMPLE_THEMES;
  }

  hostConnected() {
    this.host.activeThemeId = DEFAULT_THEME_ID;
    this.host.appearance = "device";
    this.host.nativeTheme = false;
    this.updateThemes();
  }
}
