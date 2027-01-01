/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CopyButton } from "chrome://global/content/aboutwebrtc/copyButton.mjs";

function getPref(path) {
  switch (Services.prefs.getPrefType(path)) {
    case Services.prefs.PREF_BOOL:
      return Services.prefs.getBoolPref(path);
    case Services.prefs.PREF_INT:
      return Services.prefs.getIntPref(path);
    case Services.prefs.PREF_STRING:
      return Services.prefs.getStringPref(path);
  }
  return "";
}

class ConfigurationList {
  constructor(prefPaths) {
    this.list = document.createElement("list");
    this.list.classList.add("prefList");
    this.update(prefPaths);
  }

  /** @return {Element} */
  view() {
    return this.list;
  }

  #setPrefPaths(prefPaths) {
    const added = new Set(prefPaths);
    for (const item of [...this.list.children]) {
      if (!added.delete(item.dataset.prefPath)) {
        item.remove();
      }
    }

    for (const path of added) {
      const item = document.createElement("li");
      item.dataset.prefPath = path;

      const pathSpan = document.createElement("span");
      pathSpan.textContent = path;
      pathSpan.classList.add("pathDisplay");

      const valueSpan = document.createElement("span");
      valueSpan.classList.add("valueDisplay");

      item.append(new CopyButton(() => path).element, pathSpan, valueSpan);
      this.list.appendChild(item);
    }
  }

  update(prefPaths) {
    if (prefPaths) {
      this.#setPrefPaths(prefPaths);
    }
    for (const item of this.list.children) {
      const span = item.querySelector(".valueDisplay");
      const value = String(getPref(item.dataset.prefPath));
      if (span.textContent !== value) {
        span.textContent = value;
      }
    }
  }
}

export { ConfigurationList };
