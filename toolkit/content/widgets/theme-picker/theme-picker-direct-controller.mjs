/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { XPCOMUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/XPCOMUtils.sys.mjs"
);
const lazy = XPCOMUtils.declareLazy({
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  // eslint-disable-next-line mozilla/no-browser-refs-in-toolkit
  ThemesList: "moz-src:///browser/themes/ThemesList.sys.mjs",
});

/**
 * @import { ReactiveController } from "chrome://global/content/vendor/lit.all.mjs";
 * @import { ThemePicker, ThemechangeEvent, ThemechangeEventDetail } from "./theme-picker.mjs";
 */

const PREF_SYSTEM_USES_DARK = "ui.systemUsesDarkTheme";
const PREF_NATIVE_THEME = "browser.theme.native-theme";
const PREF_ACTIVE_THEME_ID = "extensions.activeThemeID";

/**
 * @implements {ReactiveController}
 */
export class ThemePickerDirectController {
  /**
   * @param {ThemePicker} host
   */
  constructor(host) {
    this.host = host;
    this.host.addController(this);
    this.lazy = XPCOMUtils.declareLazy({
      activeThemeId: {
        pref: PREF_ACTIVE_THEME_ID,
        default: "",
        onUpdate: () => this.updateHost(),
      },
      nativeTheme: {
        pref: PREF_NATIVE_THEME,
        default: false,
        onUpdate: () => this.updateHost(),
      },
      systemUsesDark: {
        pref: PREF_SYSTEM_USES_DARK,
        default: -1,
        onUpdate: () => this.updateHost(),
      },
    });

    this.host.addEventListener(
      "themechange",
      /** @param {ThemechangeEvent} e */
      e => this.onThemechange(e.detail)
    );
    this.host.addEventListener("themepickershown", () => this.shown());
  }

  get source() {
    return this.host.getAttribute("installsource") || "unknown";
  }

  shown() {
    Glean.themePicker.shown.record({
      source: this.source,
      layout: this.host.layout || "unknown",
    });
  }

  hostConnected() {
    this.refreshThemes();
    lazy.AddonManager.addAddonListener(this);
    Services.obs.addObserver(this.updateHost, "look-and-feel-changed");
    this.updateHost();
  }

  hostDisconnected() {
    this.pendingThemes = null;
    lazy.AddonManager.removeAddonListener(this);
    Services.obs.removeObserver(this.updateHost, "look-and-feel-changed");
  }

  async refreshThemes() {
    const request = lazy.ThemesList.getThemesInfo();
    this.pendingThemes = request;
    const themes = await request;
    if (this.pendingThemes === request) {
      this.pendingThemes = null;
      this.host.themes = themes;
    }
  }

  onInstalled(addon) {
    if (addon.type === "theme") {
      this.refreshThemes();
    }
  }

  onUninstalled(addon) {
    if (addon.type === "theme") {
      this.refreshThemes();
    }
  }

  /**
   * @param {ThemechangeEventDetail} state
   */
  async onThemechange({ property, value }) {
    switch (property) {
      case "theme":
        await this.setTheme(String(value));
        break;
      case "appearance":
        if (value == "device") {
          Services.prefs.clearUserPref(PREF_SYSTEM_USES_DARK);
        } else {
          Services.prefs.setIntPref(
            PREF_SYSTEM_USES_DARK,
            value == "light" ? 0 : 1
          );
        }
        Glean.themePicker.change.record({
          source: this.source,
          layout: this.host.layout || "unknown",
          property,
          appearance: String(value),
        });
        break;
      case "nativeTheme":
        Services.prefs.setBoolPref(PREF_NATIVE_THEME, Boolean(value));
        Glean.themePicker.change.record({
          source: this.source,
          layout: this.host.layout || "unknown",
          property,
          native_theme: Boolean(value),
        });
        break;
    }
  }

  /**
   * @param {string} themeId
   */
  setTheme(themeId) {
    return lazy.ThemesList.enableTheme(themeId, {
      source: this.source,
      layout: this.host.layout,
    });
  }

  updateHost = () => {
    this.host.activeThemeId = this.lazy.activeThemeId;
    this.host.nativeTheme = this.lazy.nativeTheme;
    if (this.lazy.systemUsesDark == 0) {
      this.host.appearance = "light";
    } else if (this.lazy.systemUsesDark == 1) {
      this.host.appearance = "dark";
    } else {
      this.host.appearance = "device";
    }
    this.host.deviceAppearance = Services.appinfo
      .contentThemeDerivedColorSchemeIsDark
      ? "dark"
      : "light";
  };
}
