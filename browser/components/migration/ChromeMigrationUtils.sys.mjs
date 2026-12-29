/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

const S100NS_FROM1601TO1970 = 0x19db1ded53e8000;
const S100NS_PER_MS = 10;
const CHROME_PAGE_TRANSITION_CORE_MASK = 0xff;

async function readExtension(directory) {
  const versions = [];
  for (const child of await IOUtils.getChildren(directory)) {
    if ((await IOUtils.stat(child)).type == "directory") {
      versions.push(PathUtils.filename(child));
    }
  }
  if (!versions.length) {
    return null;
  }

  // Chrome can leave several versions of one extension on disk.
  versions.sort((a, b) => Services.vc.compare(b, a));
  const root = PathUtils.join(directory, versions[0]);
  const manifest = await IOUtils.readJSON(PathUtils.join(root, "manifest.json"));
  if (manifest.app) {
    return null;
  }

  let messages;
  async function localize(value) {
    if (typeof value != "string") {
      return null;
    }
    if (!value.startsWith("__MSG_") || !value.endsWith("__")) {
      return value;
    }
    if (!messages) {
      const locale = manifest.default_locale;
      if (!locale || !/^[a-zA-Z0-9_-]+$/.test(locale)) {
        return null;
      }
      try {
        messages = await IOUtils.readJSON(
          PathUtils.join(root, "_locales", locale, "messages.json")
        );
      } catch (error) {
        // A missing localized description does not invalidate a literal name.
        console.error(error);
        return null;
      }
    }
    return messages[value.slice(6, -2)]?.message ?? null;
  }

  const name = await localize(manifest.name);
  if (!name) {
    return null;
  }
  return {
    id: PathUtils.filename(directory),
    name,
    description: await localize(manifest.description),
  };
}

export var ChromeMigrationUtils = {
  /**
   * Read extensions from the selected profile, including a directory
   * granted through the file picker.
   *
   * @param {string} profilePath Absolute path to the Chrome profile.
   * @returns {Promise<object[]>} Installed extensions, excluding Chrome apps.
   */
  async getExtensionList(profilePath) {
    const extensions = [];
    const path = PathUtils.join(profilePath, "Extensions");
    for (const child of await IOUtils.getChildren(path, { ignoreAbsent: true })) {
      try {
        if ((await IOUtils.stat(child)).type == "directory") {
          const extension = await readExtension(child);
          if (extension) {
            extensions.push(extension);
          }
        }
      } catch (error) {
        // An incomplete installation must not hide the other extensions.
        console.error(error);
      }
    }
    return extensions;
  },

  /**
   * @param {string} chromeProjectName Name of the Chromium-based browser.
   * @returns {Promise<string|null>} First existing data directory.
   */
  async getDataPath(chromeProjectName = "Chrome") {
    const SNAP_REAL_HOME = "SNAP_REAL_HOME";

    const SUB_DIRECTORIES = {
      Brave: [["Home", ".config", "BraveSoftware", "Brave-Browser"]],
      Chrome: [["Home", ".config", "google-chrome"]],
      "Chrome Beta": [["Home", ".config", "google-chrome-beta"]],
      "Chrome Dev": [["Home", ".config", "google-chrome-unstable"]],
      Chromium: [
        ["Home", ".config", "chromium"],
        // If we're installed normally, we can look for Chromium installed
        // as a Snap on Ubuntu Linux by looking here.
        ["Home", "snap", "chromium", "common", "chromium"],
        // If we're installed as a Snap, "Home" is a special place that
        // the Snap environment has given us, and the Chromium data is
        // not within it. We want to, instead, start at the path set
        // on the environment variable "SNAP_REAL_HOME".
        // See: https://snapcraft.io/docs/environment-variables#heading--snap-real-home
        [SNAP_REAL_HOME, "snap", "chromium", "common", "chromium"],
      ],
      Edge: [["Home", ".config", "microsoft-edge"]],
      Opera: [["Home", ".config", "opera"]],
      Vivaldi: [["Home", ".config", "vivaldi"]],
    };
    let options = SUB_DIRECTORIES[chromeProjectName];
    if (!options) {
      return null;
    }

    for (let subfolders of options) {
      let rootDir = subfolders[0];
      try {
        let targetPath;

        if (rootDir == SNAP_REAL_HOME) {
          targetPath = Services.env.get("SNAP_REAL_HOME");
        } else {
          targetPath = Services.dirsvc.get(rootDir, Ci.nsIFile).path;
        }

        targetPath = PathUtils.join(targetPath, ...subfolders.slice(1));
        if (await IOUtils.exists(targetPath)) {
          return targetPath;
        }
      } catch (ex) {
        // The path logic here shouldn't error, so log it:
        console.error(ex);
      }
    }
    return null;
  },

  /**
   * Chrome stores timestamps in microseconds since January 1, 1601.
   *
   * @param {number} aTime Chrome time
   * @param {string|number|Date} aFallbackValue a date or timestamp (valid argument
   *   for the Date constructor) that will be used if the chrometime value passed is
   *   invalid.
   * @returns {Date} converted Date object
   */
  chromeTimeToDate(aTime, aFallbackValue) {
    // The date value may be 0 in some cases. Because of the subtraction below,
    // that'd generate a date before the unix epoch, which can upset consumers
    // due to the unix timestamp then being negative. Catch this case:
    if (!aTime) {
      return new Date(aFallbackValue);
    }
    return new Date((aTime * S100NS_PER_MS - S100NS_FROM1601TO1970) / 10000);
  },

  /**
   * Convert Date object to Chrome time format. For details on Chrome time, see
   * chromeTimeToDate.
   *
   * @param {Date|number} aDate Date object or integer equivalent
   * @returns {number} Chrome time
   */
  dateToChromeTime(aDate) {
    return (aDate * 10000 + S100NS_FROM1601TO1970) / S100NS_PER_MS;
  },

  /**
   * Convert a Chrome visit transition to the closest Places transition type.
   * Only the core transition (the low byte) is considered; qualifier bits are
   * ignored. The Chrome core transition values are defined in:
   * https://source.chromium.org/chromium/chromium/src/+/main:ui/base/page_transition_types.h;l=29-113;drc=23246e7a66e250e1221b9488c0ff3a44d83af097
   *
   * @param {number|null} chromeTransition
   *   The `transition` column of the Chrome `visits` table, or null if
   *   unavailable.
   * @param {number} typedCount
   *   The `typed_count` of the URL, used as a fallback when
   *   `chromeTransition` is null.
   * @returns {number} One of `PlacesUtils.history.TRANSITIONS`.
   */
  chromeTransitionToPlaces(chromeTransition, typedCount) {
    const { TRANSITIONS } = lazy.PlacesUtils.history;
    if (chromeTransition == null) {
      return typedCount > 0 ? TRANSITIONS.TYPED : TRANSITIONS.LINK;
    }
    switch (chromeTransition & CHROME_PAGE_TRANSITION_CORE_MASK) {
      case 1: // TYPED
      case 5: // GENERATED
      case 9: // KEYWORD
      case 10: // KEYWORD_GENERATED
        return TRANSITIONS.TYPED;
      case 2: // AUTO_BOOKMARK
        return TRANSITIONS.BOOKMARK;
      case 3: // AUTO_SUBFRAME
        return TRANSITIONS.EMBED;
      case 4: // MANUAL_SUBFRAME
        return TRANSITIONS.FRAMED_LINK;
      case 8: // RELOAD
        return TRANSITIONS.RELOAD;
      default:
        return TRANSITIONS.LINK;
    }
  },

  /**
   * Merge the children of the same Chrome bookmark root coming from several
   * bookmark files (e.g. "Bookmarks" and "AccountBookmarks"). URL items are
   * concatenated in order; folders with the same name are merged recursively
   * so that a subfolder present in more than one file yields a single folder
   * holding the items from all of them. The input arrays are not modified.
   *
   * @param {Array<Array<object>|undefined>} childrenArrays
   *   The per-file children arrays for a given root, in import order.
   * @returns {Array<object>} The merged list of Chrome bookmark items.
   */
  mergeBookmarkChildren(childrenArrays) {
    let merged = [];
    let foldersByName = new Map();
    for (let children of childrenArrays) {
      if (!children) {
        continue;
      }
      for (let item of children) {
        if (item.type == "folder") {
          let existing = foldersByName.get(item.name);
          if (existing) {
            existing.children = this.mergeBookmarkChildren([
              existing.children,
              item.children,
            ]);
            continue;
          }
          let folder = {
            ...item,
            children: this.mergeBookmarkChildren([item.children]),
          };
          foldersByName.set(item.name, folder);
          merged.push(folder);
        } else {
          merged.push(item);
        }
      }
    }
    return merged;
  },
};
