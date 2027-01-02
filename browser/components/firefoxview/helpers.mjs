/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const MAX_TABS_FOR_RECENT_BROWSING = 5;

export function escapeHtmlEntities(text) {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function recordContextMenuTelemetry(dataType, menuAction) {
  Glean.firefoxviewNext.contextMenuTabs.record({
    menu_action: menuAction,
    data_type: dataType,
  });
}
