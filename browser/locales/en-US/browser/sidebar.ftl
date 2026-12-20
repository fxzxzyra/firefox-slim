# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

menu-view-resource-monitor =
  .label = Resource Monitor

# Label for the Open Tabs entry in the View > Sidebars menu bar menu.
# "Open Tabs" is a noun phrase referring to the tabs currently open in
# the browser, not an instruction to open tabs.
menu-view-open-tabs =
  .label = Open Tabs

sidebar-options-menu-button =
  .title = Open menu

# Accessible label for the splitter used to resize the sidebar.
sidebar-resize-splitter =
  .aria-label = Resize sidebar

## Labels for sidebar customize panel

sidebar-customize-extensions-header2 = Extensions
sidebar-customize-firefox-tools-header2 =
  .label = Tools
sidebar-customize-firefox-settings = Manage { -brand-short-name } settings
sidebar-vertical-tabs =
  .label = Vertical tabs
sidebar-settings2 =
  .label = Settings
sidebar-hide-tabs-and-sidebar =
  .label = Hide tabs and sidebar
sidebar-open-tools-from-sidebar =
  .label = Open tools from sidebar
sidebar-show-on-the-right =
  .label = Move sidebar to the right
sidebar-show-on-the-left =
  .label = Move sidebar to the left
# Option to automatically expand the collapsed sidebar when the mouse pointer
# hovers over it.
expand-sidebar-on-hover =
  .label = Expand sidebar on hover
# Option to show a preview of the most recently active tabs when the mouse
# pointer hovers over the Open Tabs button in the sidebar.
sidebar-show-preview-on-hover =
  .label = Show preview on hover
sidebar-manage-extensions2 = Manage all extensions

## Labels for sidebar context menu items

sidebar-context-menu-manage-extension =
  .label = Manage extension
sidebar-context-menu-report-extension =
  .label = Report extension
sidebar-context-menu-open-in-tab =
  .label = Open in New Tab
sidebar-context-menu-open-in-container-tab =
  .label = Open in New Container Tab
sidebar-context-menu-open-in-window =
  .label = Open in New Window
sidebar-context-menu-open-in-private-window =
  .label = Open in New Private Window
sidebar-context-menu-forget-site =
  .label = Clear All Data for Website…
sidebar-context-menu-bookmark-tab =
  .label = Bookmark Tab…
sidebar-context-menu-copy-link =
  .label = Copy Link
sidebar-context-menu-hide-sidebar =
  .label = Hide Sidebar
sidebar-context-menu-enable-vertical-tabs =
  .label = Turn on Vertical Tabs
sidebar-context-menu-customize-sidebar =
  .label = Customize Sidebar
# Variables:
#   $deviceName (String) - The name of the device the user is closing a tab for
sidebar-context-menu-close-remote-tab =
  .label = Close tab on { $deviceName }
sidebar-context-menu-remove-extension2 =
  .label = Remove from { -brand-short-name }
sidebar-context-menu-unpin-extension =
  .label = Remove from Sidebar

## Labels for sidebar bookmarks context menu items

sidebar-bookmarks-context-menu-edit-bookmark =
  .label = Edit Bookmark…
sidebar-bookmarks-context-menu-delete-bookmark =
  .label = Delete Bookmark
sidebar-bookmarks-context-menu-delete-separator =
  .label = Delete

## Labels for sidebar open tabs context menu items

# Label for the context menu item that closes the tab the user
# right-clicked in the Open Tabs sidebar panel.
sidebar-opentabs-context-close-tab =
  .label = Close Tab

## Labels for the open tabs panel options menu

# Heading in the Open Tabs panel options menu for the group of
# tab sorting options, which appear directly beneath this heading.
sidebar-opentabs-sort-by-heading =
  .label = Sort by

# Sort option that lists tabs in the order they appear on the tab strip.
sidebar-opentabs-sort-option-order =
  .label = Tab order

# Sort option that lists tabs by most recent activity, newest first.
sidebar-opentabs-sort-option-recency =
  .label = Recently active

## Labels for the open tabs hover preview

# Heading at the top of the preview shown when hovering the Open Tabs button
# in the sidebar. "Recent tabs" refers to the tabs that were active most
# recently, not to tabs that were recently opened.
sidebar-opentabs-preview-heading = Recent tabs

# Tooltip for the button that closes a tab from the Open Tabs hover preview.
# Variables:
#   $tabTitle (String) - Title of tab being closed
sidebar-opentabs-preview-close-tab =
  .title = Close { $tabTitle }

# Tooltip for the button that mutes a tab from the Open Tabs hover preview.
sidebar-opentabs-preview-mute-tab =
  .title = Mute tab

# Tooltip for the button that unmutes a tab from the Open Tabs hover preview.
sidebar-opentabs-preview-unmute-tab =
  .title = Unmute tab

## Labels for sidebar menu items.

# Label for the Open Tabs panel in the sidebar tools list and customize
# menu. "Open tabs" is a noun phrase referring to the tabs currently open
# in the browser, not an instruction to open tabs.
sidebar-menu-open-tabs-label =
  .label = Open tabs
sidebar-menu-bookmarks-label =
  .label = Bookmarks
sidebar-menu-customize-label =
  .label = Customize sidebar

sidebar-menu-resource-monitor-label =
  .label = Resource monitor
sidebar-menu-more-tools-label =
  .label = More tools

## Tooltips for sidebar menu items.

# The tooltip to show over the bookmarks icon, when bookmarks is not currently showing.
# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-menu-open-bookmarks-tooltip = Open bookmarks ({ $shortcut })

# The tooltip to show over the bookmarks icon, when bookmarks is currently showing.
# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-menu-close-bookmarks-tooltip = Close bookmarks ({ $shortcut })

## Headings for sidebar menu panels.

sidebar-panel-header-close-button =
  .tooltiptext = Close
sidebar-menu-customize-header =
  .heading = Customize sidebar

# Heading shown at the top of the Open Tabs sidebar panel. "Open tabs"
# refers to the tabs currently open in the browser.
sidebar-menu-open-tabs-header =
  .heading = Open tabs

sidebar-menu-bookmarks-header =
  .heading = Bookmarks

## Labels for sidebar bookmarks panel folder names.

sidebar-bookmarks-folder-menu = Bookmarks Menu
sidebar-bookmarks-folder-toolbar = Bookmarks Toolbar
sidebar-bookmarks-folder-other = Other Bookmarks
sidebar-bookmarks-folder-mobile = Mobile Bookmarks

## Titles for sidebar menu panels.

sidebar-bookmarks-title = Bookmarks
sidebar-customize-title = Customize sidebar

# Title of the Open Tabs sidebar panel. "Open tabs" refers to the tabs
# currently open in the browser.
sidebar-opentabs-title = Open tabs

# Title attribute for the pinned tabs section in the Open Tabs sidebar
# panel.
sidebar-opentabs-pinned-tabs =
  .title = Pinned tabs

# Heading shown above the tab list for the currently focused window
# in the Open Tabs sidebar panel.
# Variables:
#   $winID (Number) - The position of the window in the open windows list.
sidebar-opentabs-current-window-header =
  .heading = Window { $winID } (current)

# Heading shown above the tab list for a non-focused window in the
# Open Tabs sidebar panel.
# Variables:
#   $winID (Number) - The position of the window in the open windows list.
sidebar-opentabs-window-header =
  .heading = Window { $winID }

show-sidebars =
  .tooltiptext = Show sidebars
  .label = Sidebars

## Tooltips for the sidebar toolbar widget.

# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-widget-expand-sidebar2 =
  .tooltiptext = Expand sidebar ({ $shortcut })
  .label = Sidebars

# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-widget-collapse-sidebar2 =
  .tooltiptext = Collapse sidebar ({ $shortcut })
  .label = Sidebars

# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-widget-show-sidebar2 =
  .tooltiptext = Show sidebar ({ $shortcut })
  .label = Sidebars

# Variables:
#   $shortcut (String) - The OS specific keyboard shortcut.
sidebar-widget-hide-sidebar2 =
  .tooltiptext = Hide sidebar ({ $shortcut })
  .label = Sidebars
