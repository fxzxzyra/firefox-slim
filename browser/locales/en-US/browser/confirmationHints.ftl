# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Confirmation hints

# Subtle notification shown when Extensions button moves into the application menu.
confirmation-hint-extensions-button-hidden = Moved to menu
confirmation-hint-page-bookmarked = Saved to bookmarks
confirmation-hint-pin-tab = Pinned!
confirmation-hint-pin-tab-description = Right-click the tab to unpin it.
confirmation-hint-screenshot-copied = Screenshot copied!
confirmation-hint-tab-group-saved = Tab group saved
# Variables:
#   $tabCount (Number): The number of duplicate tabs closed, at least 1.
confirmation-hint-duplicate-tabs-closed =
  { $tabCount ->
      [one] Closed { $tabCount } tab
      *[other] Closed { $tabCount } tabs
  }
