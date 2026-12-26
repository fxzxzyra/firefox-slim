(components-sidebar)=

# Sidebar

The sidebar hosts extension pages and extension action popups. Firefox View
provides bookmark, history, tab and download management. Vertical tabs remain a
separate browser layout capability.

`browser-sidebar.js` contains `SidebarController`, which manages panel lifecycles.
`SidebarManager.sys.mjs` owns global preferences and startup work, while
`SidebarState.sys.mjs` owns each window's state. The launcher, panel header and
customization page use Lit components.

## Extension panels

Extensions register sidebar pages through `sidebarAction`. Extension
action popups use the same sidebar host while retaining their popup API identity:
a popup is created when opened and destroyed when closed, and moving focus to the
webpage leaves it open.

The launcher displays installed extensions. Users can customize its pinned items;
`sidebar.extensions.unpinned` records extensions excluded from the launcher.
The customization panel is the only built-in sidebar page. Browser management
features belong in Firefox View rather than adding another built-in panel.

## State Management

The sidebar includes a variety of options that users can customize, such as:

- Sidebar visibility (e.g., expand on hover, hide tabs and sidebar)
- Sidebar position (left or right)
- Tab strip orientation (vertical or horizontal)
- Pinned extension entries

These options are stored internally as preference values, meaning they persist across
browser windows. For example, if you have two windows open and move the sidebar to the
right in one of them, the other window's sidebar will also move to the right.

In addition to these preferences, there are also *state* values that depend on user
interaction, such as:

- Whether the launcher is expanded, collapsed, or hidden
- Which panel is currently open
- The width of the launcher and panel

These state values are usually stored in `SessionStore`. However, if the user has
disabled session restore (e.g., via permanent private browsing mode), they are serialized
and stored under the `sidebar.backupState` preference instead.

State values are per-window and do not carry over between windows. For example, if you
load a panel in one window, other windows will not display that same panel.

### SidebarState: Per-Window State

`SidebarState` tracks and updates sidebar-related UI state within a specific browser
window. It acts as the single source of truth for the sidebar's current state in that
window. In practice, it functions as a "reactive controller," handling user interactions,
maintaining internal state values, and determining the appropriate DOM updates.

When state values are changed, `SidebarState` immediately applies corresponding
adjustments to the UI. For example:

- The `userLauncherVisible` is intended to reflect a users choice, so when it is set to `false` - as when toggling the sidebar button to hide the launcher that behavior is respected in future interactions. The `launcherVisible` is read-only, derived from a
  `sidebar.visibility`'s defined behavior which is described as properties on the VISIBILITY_MODES object.
- When `launcherWidth` or `panelWidth` are updated, inline CSS is modified to ensure
  that the sidebar does not occupy more than 75% of the browser's width.

### SidebarManager: Global State

`SidebarManager` handles listening to preference values, global events, and loading the
"backup state" if necessary. When such handlers are triggered, `SidebarManager` delegates
tasks to each instance of `SidebarController` (a per-window module).

Use cases for `SidebarManager` include:

- Updating visibility preferences when the tab orientation changes.
- Managing extension launcher preferences.
- Detecting when the sidebar button is removed from `CustomizableUI`, thereby signaling
  all `SidebarController` instances to close the sidebar if it is open.

:::{note}
`SidebarManager` should also be responsible for updating the customize panel when
preferences are changed from another source, but that is currently not the case. This
should be addressed in [Bug 1945530](https://bugzil.la/1945530).
:::

### Example Workflows

#### Per-Window State Change

Suppose a user clicks the toolbar button to show the sidebar. This is how the interaction
is handled:

1. `SidebarController.handleToolbarButtonClick()` is called, which sets
   `state.userLauncherVisible`.
2. `SidebarState` applies the new derived `launcherVisible`, removing the `hidden`
   attribute from the launcher element.

#### Global State Change

Suppose a user removes the toolbar button. Since `CustomizableUI` changes are shared
across windows, this is treated as a global state change. The interaction is handled as
follows:

1. `CustomizableUI` notifies listeners (including `SidebarManager`) about a widget
   removal.
2. `SidebarManager.onWidgetRemoved()` is called to handle the event.
3. `onWidgetRemoved` calls the `hide()` function on every `SidebarController` instance.
