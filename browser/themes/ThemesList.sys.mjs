/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
});

const DEFAULT_THEME_ID = "default-theme@mozilla.org";
const DEFAULT_THEME_COLORS = {
  light: {
    type: "gradient",
    value: "linear-gradient(96deg, #EADDFF 39.84%, #FFDBC5 101.72%)",
  },
  dark: {
    type: "gradient",
    value: "linear-gradient(96deg, #3E315F 39.84%, #701c07 101.72%)",
  },
};

/** Lists and switches locally installed themes. */
class ThemesList {
  #installSource;

  constructor({ installSource }) {
    this.#installSource = installSource;
  }

  async getThemesInfo() {
    const addons = await lazy.AddonManager.getAddonsByTypes(["theme"]);
    return addons
      .filter(addon => !addon.hidden && !addon.appDisabled)
      .map(addon => ({
        id: addon.id,
        name: addon.name,
        themePickerColors:
          addon.id === DEFAULT_THEME_ID ? DEFAULT_THEME_COLORS : null,
      }));
  }

  async updateThemeState(themeId, enabled, { layout } = {}) {
    const addon = await lazy.AddonManager.getAddonByID(themeId);
    if (!addon || addon.type !== "theme") {
      return false;
    }
    if (!enabled) {
      await addon.disable();
      return true;
    }
    await addon.enable();
    Glean.themePicker.change.record({
      source: this.#installSource,
      layout: layout ?? "unknown",
      property: "theme",
      theme_id: themeId,
    });
    return true;
  }
}

export async function getThemesList({ installSource }) {
  if (!installSource) {
    throw new Error("getThemesList installSource option is mandatory");
  }
  return new ThemesList({ installSource });
}
