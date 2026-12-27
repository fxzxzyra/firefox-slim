/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * SidebarController handles logic such as toggling sidebar panels,
 * dynamically adding menubar menu items for the View -> Sidebar menu,
 * and provides APIs for sidebar extensions, etc.
 */

const { DeferredTask } = ChromeUtils.importESModule(
  "resource://gre/modules/DeferredTask.sys.mjs"
);

const EXPAND_ON_HOVER_DEBOUNCE_TIMEOUT_MS = 1000;
const LAUNCHER_SPLITTER_WIDTH = 4;

var SidebarController = {
  get sidebars() {
    if (this._sidebars) {
      return this._sidebars;
    }

    return this.generateSidebarsMap();
  },

  generateSidebarsMap() {
    this._sidebars = new Map();

    this._sidebars.set("viewCustomizeSidebar", {
      url: "chrome://browser/content/sidebar/sidebar-customize.html",
      l10nId: "sidebar-menu-customize-label",
      iconUrl: "chrome://global/skin/icons/settings.svg",
      gleanEvent: Glean.sidebarCustomize.panelToggle,
    });

    return this._sidebars;
  },

  /**
   * Returns the extension launcher items keyed by sidebar command
   */
  get extensionItems() {
    if (this._extensionItems) {
      return this._extensionItems;
    }

    this._extensionItems = new Map();
    this.getExtensions().forEach(extension => {
      this._extensionItems.set(extension.commandID, extension);
    });
    return this._extensionItems;
  },

  // Avoid getting the browser element from init() to avoid triggering the
  // <browser> constructor during startup if the sidebar is hidden.
  get browser() {
    if (this.extensionPopup?.browser) {
      return this.extensionPopup.browser;
    }
    if (this._browser) {
      return this._browser;
    }
    return (this._browser = document.getElementById("sidebar"));
  },
  POSITION_START_PREF: "sidebar.position_start",
  DEFAULT_SIDEBAR_ID: "viewCustomizeSidebar",
  VISIBILITY_PREF: "sidebar.visibility",

  // lastOpenedId is set in show() but unlike currentID it's not cleared out on hide
  // and isn't persisted across windows
  lastOpenedId: null,

  _box: null,
  _pinnedTabsContainerNode: null,
  _pinnedTabsItemsWrapperNode: null,
  _pinnedTabsSplitterNode: null,

  /**
   * The pinned tabs container.
   *
   * @returns {Element}
   */
  get _pinnedTabsContainer() {
    this._pinnedTabsContainerNode ??= document.getElementById(
      "pinned-tabs-container"
    );
    return this._pinnedTabsContainerNode;
  },

  /**
   * The items wrapper which holds the collection of pinned tabs.
   *
   * @returns {Element}
   */
  get _pinnedTabsItemsWrapper() {
    this._pinnedTabsItemsWrapperNode ??=
      this._pinnedTabsContainer.shadowRoot.querySelector(
        "[part=items-wrapper]"
      );
    return this._pinnedTabsItemsWrapperNode;
  },

  /**
   * The splitter that separates pinned + unpinned tabs in vertical mode.
   *
   * @returns {Element}
   */
  get _pinnedTabsSplitter() {
    this._pinnedTabsSplitterNode ??= document.getElementById(
      "vertical-pinned-tabs-splitter"
    );
    return this._pinnedTabsSplitterNode;
  },

  _splitter: null,
  _inited: false,
  _uninitializing: false,
  _verticalNewTabListenerAdded: false,
  _localesObserverAdded: false,
  _mainResizeObserverAdded: false,
  _windowRestoredObserverAdded: false,
  _mainResizeObserver: null,
  _activeViewTransition: null,
  _viewTransitionPromise: null,
  _panelLoadController: null,
  _inViewTransitionUpdate: false,
  _collapsedWidthMeasurementID: 0,
  _expandOnHoverToggleID: 0,

  _initDeferred: Promise.withResolvers(),

  _initialUIStateUpdated: false,

  /**
   * Latched true synchronously by SessionStore.restoreSidebar before it
   * kicks off updateUIState. Tells startDelayedLoad that session restore is
   * providing state for this window and it should wait for the per-window
   * sessionstore-single-window-restored notification instead of loading
   * backup state. Once set, stays set for the life of this controller.
   */
  _sessionRestoreStateReceived: false,

  markSessionRestoreStateReceived() {
    this._sessionRestoreStateReceived = true;
  },

  // A promise resolved once the Sidebar has rendered its initial state.
  get promiseInitialized() {
    return this._initDeferred.promise;
  },

  get initialized() {
    return this._inited;
  },

  get uninitializing() {
    return this._uninitializing;
  },

  get inSingleTabWindow() {
    return (
      !window.toolbar.visible ||
      window.document.documentElement.hasAttribute("taskbartab") ||
      window.document.documentElement.hasAttribute("mini-window")
    );
  },

  get sidebarContainer() {
    if (!this._sidebarContainer) {
      // This is the *parent* of the `sidebar-main` component. Its ID is "sidebar-container
      this._sidebarContainer = document.getElementById("sidebar-container");
    }
    return this._sidebarContainer;
  },

  get sidebarMain() {
    if (!this._sidebarMain) {
      this._sidebarMain = document.querySelector("sidebar-main");
    }
    return this._sidebarMain;
  },

  get contentArea() {
    if (!this._contentArea) {
      this._contentArea = document.getElementById("tabbrowser-tabbox");
    }
    return this._contentArea;
  },

  get toolbarButton() {
    if (!this._toolbarButton) {
      this._toolbarButton = document.getElementById("sidebar-button");
    }
    return this._toolbarButton;
  },

  get isLauncherDragging() {
    return this._launcherSplitter.getAttribute("state") === "dragging";
  },

  get isPinnedTabsDragging() {
    return this._pinnedTabsSplitter.getAttribute("state") === "dragging";
  },

  get unpinnedExtensionIds() {
    return this._unpinnedExtensionIdsPref
      ? this._unpinnedExtensionIdsPref.split(",")
      : [];
  },

  get launcherSplitter() {
    return this._launcherSplitter;
  },

  /**
   * The sidebar header, which also functions as a switcher when the launcher
   * is hidden.
   *
   * @return {SidebarPanelHeader}
   */
  get panelHeader() {
    return (this._panelHeader ??= document.getElementById(
      "sidebar-panel-header"
    ));
  },

  init() {
    // Initialize global state manager.
    this.SidebarManager;

    // Initialize per-window state manager.
    if (!this._state) {
      this._state = new this.SidebarState(this);
    }

    // Watch for the nav toolbox being hidden in fullscreen (both DOM fullscreen
    // and F11 autohide set fullscreenNavToolboxHidden) to sync the sidebar.
    this._fullscreenObserver = new MutationObserver(() => {
      this._state.navToolboxCollapsed = document.documentElement.hasAttribute(
        "fullscreenNavToolboxHidden"
      );
    });

    this._fullscreenObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["fullscreenNavToolboxHidden"],
    });
    this._state.navToolboxCollapsed = document.documentElement.hasAttribute(
      "fullscreenNavToolboxHidden"
    );

    this._box = document.getElementById("sidebar-box");
    this._splitter = document.getElementById("sidebar-splitter");
    this._launcherSplitter = document.getElementById(
      "sidebar-launcher-splitter"
    );
    if (!this._splitterAriaUpdateTask) {
      this._splitterAriaUpdateTask = new DeferredTask(
        () => this._updateSplitterAriaAttributes(),
        0
      );
    }
    this._openPopups = new Set();
    this._escapedWhileHovered = false;
    this._mouseLeftSinceEscape = false;
    if (
      Services.prefs.getBoolPref(
        "browser.tabs.allow_transparent_browser",
        false
      )
    ) {
      this.browser.setAttribute("transparent", "true");
    }

    if (this._mainResizeObserver) {
      this._mainResizeObserver.disconnect();
      this._mainResizeObserverAdded = false;
    }
    this._mainResizeObserver = new ResizeObserver(([entry]) =>
      this._handleLauncherResize(entry)
    );

    if (!BrowserHandler.kiosk) {
      if (!customElements.get("sidebar-main")) {
        ChromeUtils.importESModule(
          "chrome://browser/content/sidebar/sidebar-main.mjs",
          { global: "current" }
        );
      }
      if (!customElements.get("sidebar-panel-header")) {
        ChromeUtils.importESModule(
          "chrome://browser/content/sidebar/sidebar-panel-header.mjs",
          { global: "current" }
        );
      }
      this._sidebarMainKeydownHandler = e => {
        if (e.key === "Escape") {
          this.collapseOnEscape();
        }
      };
      window.addEventListener("keydown", this._sidebarMainKeydownHandler);
      this.componentsLoaded = true;
      this._state.initializeState();

      if (!this._mainResizeObserverAdded) {
        this._mainResizeObserver.observe(this.sidebarContainer);
        this._mainResizeObserverAdded = true;
      }
      if (!this._browserResizeObserver) {
        this._browserResizeObserver = () => {
          // Report resize events to Glean.
          const current = this.browser.getBoundingClientRect().width;
          const previous = this._browserWidth;
          const percentage = (current / window.innerWidth) * 100;
          Glean.sidebar.resize.record({
            current: Math.round(current),
            previous: Math.round(previous),
            percentage: Math.round(percentage),
          });
          this._recordBrowserSize();
        };
        this._splitter.addEventListener("command", this._browserResizeObserver);
      }
      this._enablePinnedTabsSplitterDragging();

      // Record Glean metrics.
      this.recordVisibilitySetting();
      this.recordPositionSetting();
      this.recordTabsLayoutSetting();
    } else {
      this._disableLauncherDragging();
      this._disablePinnedTabsDragging();
    }
    // We need to update the tab strip for vertical tabs during init
    // as there will be no tabstrip-orientation-change event
    if (CustomizableUI.verticalTabsEnabled) {
      this.toggleTabstrip();
    }

    // sets the sidebar to the left or right, based on a pref
    this.setPosition();

    this._inited = true;

    if (!this._localesObserverAdded) {
      Services.obs.addObserver(this, "intl:app-locales-changed");
      this._localesObserverAdded = true;
    }
    if (!this._tabstripOrientationObserverAdded) {
      Services.obs.addObserver(this, "tabstrip-orientation-change");
      this._tabstripOrientationObserverAdded = true;
    }
    if (!this._windowRestoredObserverAdded) {
      Services.obs.addObserver(this, "sessionstore-single-window-restored");
      this._windowRestoredObserverAdded = true;
    }
  },

  uninit() {
    // Set a flag to allow us to ignore pref changes while the host document is being unloaded.
    this._uninitializing = true;
    this._activeViewTransition?.skipTransition();
    this._cancelPanelLoad();
    this._expandOnHoverToggleID++;
    this._stopExpandOnHover();
    this.extensionPopup?.destroy();
    if (this._fullscreenObserver) {
      this._fullscreenObserver.disconnect();
      this._fullscreenObserver = null;
    }

    // If this is the last browser window, persist various values that should be
    // remembered for after a restart / reopening a browser window.
    let enumerator = Services.wm.getEnumerator("navigator:browser");
    if (!enumerator.hasMoreElements()) {
      const currentState = this.getUIState();
      this.SidebarManager.setBackupState(currentState);
    }

    if (this._sidebarMainKeydownHandler) {
      window.removeEventListener("keydown", this._sidebarMainKeydownHandler);
    }
    this._sidebarMainKeydownHandler = null;
    Services.obs.removeObserver(this, "intl:app-locales-changed");
    Services.obs.removeObserver(this, "tabstrip-orientation-change");
    Services.obs.removeObserver(this, "sessionstore-single-window-restored");
    delete this._tabstripOrientationObserverAdded;
    delete this._windowRestoredObserverAdded;

    CustomizableUI.removeListener(this);

    if (this._mainResizeObserver) {
      this._mainResizeObserver.disconnect();
      this._mainResizeObserver = null;
    }

    if (this._maxWidthUpdateTask) {
      this._maxWidthUpdateTask.finalize();
      this._maxWidthUpdateTask = null;
    }

    if (this.componentsLoaded) {
      // Explicitly disconnect the sidebar elements so that listeners
      // setup by reactive controllers will also be removed.
      this.sidebarMain.remove();
      this.panelHeader.remove();
      this._panelHeader = null;
    }
    this._splitter.removeEventListener("command", this._browserResizeObserver);
    this._splitterAriaUpdateTask.finalize();
    this._splitterAriaUpdateTask = null;
    this._disableLauncherDragging();
    this._disablePinnedTabsDragging();
  },

  /**
   * Handle the launcher being resized (either manually or programmatically).
   *
   * @param {ResizeObserverEntry} entry
   */
  _handleLauncherResize(entry) {
    this._state.launcherWidth = entry.borderBoxSize[0].inlineSize;
    if (this.isLauncherDragging) {
      this._state.launcherDragActive = true;
    }
    if (this._launcherCollapsedWidthStale) {
      this.refreshLauncherCollapsedWidth();
    }
  },

  requestMaxWidthUpdate() {
    if (this.uninitializing) {
      return;
    }
    if (!this._maxWidthUpdateTask) {
      this._maxWidthUpdateTask = new DeferredTask(
        () => this._updateLauncherAndPanelMaxWidths(),
        0
      );
    }
    this._maxWidthUpdateTask.arm();
  },

  /**
   * Update the max widths on the sidebar launcher and panel, so that their
   * combined widths don't exceed 75% of the viewport width.
   */
  async _updateLauncherAndPanelMaxWidths() {
    if (this.uninitializing) {
      return;
    }
    const launcherEl = this.sidebarContainer;
    const panelEl = this._box;
    const expandOnHoverEnabled = document.documentElement.hasAttribute(
      "sidebar-expand-on-hover"
    );
    if (
      expandOnHoverEnabled ||
      !this._state.launcherExpanded ||
      !this._state.panelOpen
    ) {
      // We don't have both the launcher + panel open. Fallback to css max widths.
      launcherEl.style.removeProperty("max-width");
      panelEl.style.removeProperty("max-width");
      return;
    }
    const { launcherWidth, panelMinWidth } =
      await window.promiseDocumentFlushed(() => ({
        launcherWidth: launcherEl.getBoundingClientRect().width,
        panelMinWidth: parseFloat(getComputedStyle(panelEl).minWidth),
      }));
    if (this.uninitializing) {
      return;
    }
    launcherEl.style.maxWidth = `calc(75vw - ${panelMinWidth}px)`;
    panelEl.style.maxWidth = `calc(75vw - ${launcherWidth}px)`;
  },

  getUIState() {
    if (this.inSingleTabWindow) {
      return null;
    }
    return this._state.getProperties();
  },

  /**
   * Load the UI state information given by session store, backup state, or
   * adopted window.
   *
   * @param {SidebarStateProps} state
   */
  async updateUIState(state = {}) {
    await this.waitUntilStable(); // Finish currently scheduled tasks.
    if (this.uninitializing) {
      return;
    }
    if (
      this.extensionPopup &&
      (Object.hasOwn(state, "command") || Object.hasOwn(state, "panelOpen"))
    ) {
      this.hide({ dismissPanel: false });
    }
    const isValidSidebar = !state.command || this.sidebars.has(state.command);
    if (!isValidSidebar) {
      state.command = "";
    }
    await this._state.loadCurrentState(state);
    if (this.uninitializing) {
      return;
    }
    await this.waitUntilStable(); // Finish newly scheduled tasks.
    if (this.uninitializing) {
      return;
    }
    this.updateToolbarButton();
    if (this.sidebarVisibility === "expand-on-hover") {
      await this.toggleExpandOnHover(true);
    }
    this._initialUIStateUpdated = true;
  },

  /**
   * Toggle the vertical tabs preference.
   */
  toggleVerticalTabs() {
    Services.prefs.setBoolPref(
      "sidebar.verticalTabs",
      !this.sidebarVerticalTabsEnabled
    );
  },

  /**
   * The handler for Services.obs.addObserver.
   */
  observe(subject, topic, _data) {
    switch (topic) {
      case "intl:app-locales-changed": {
        if (this.componentsLoaded) {
          this.sidebarMain.requestUpdate();
        }
        break;
      }
      case "sessionstore-single-window-restored": {
        // If Session restore was going to call updateUIState it would have
        // done so by now.
        if (subject == window) {
          this._initDeferred.resolve();
        }
        break;
      }
      case "tabstrip-orientation-change": {
        this.promiseInitialized.then(() => this.toggleTabstrip());
        break;
      }
    }
  },

  /**
   * Build the list of panels for the "hide-launcher" panel switcher dropdown
   * rendered by the sidebar-panel-header Lit element. Lists installed extension
   * panels and the Customize panel; excludes "close sidebar" and "move to other
   * side". Customize labels are attribute-style
   * Fluent messages, so resolve their `.label` to plain strings for display.
   *
   * @returns {Promise<Array<{view: string, label: string}>>}
   */
  async getSwitcherItems() {
    const resolveLabel = async l10nId => {
      const [message] = await document.l10n.formatMessages([{ id: l10nId }]);
      return message?.attributes?.find(a => a.name === "label")?.value ?? "";
    };
    const items = [];
    for (const ext of this.getExtensions()) {
      items.push({ view: ext.view, label: ext.tooltiptext ?? "" });
    }
    const customize = this.sidebars.get("viewCustomizeSidebar");
    if (customize) {
      items.push({
        view: "viewCustomizeSidebar",
        label: await resolveLabel(customize.l10nId),
      });
    }
    return items;
  },

  updateShortcut({ keyId }) {
    let menuitem = document
      .getElementById("viewSidebarMenu")
      ?.querySelector(`[key="${keyId}"]`);
    if (!menuitem) {
      // If the menu item doesn't exist yet then the accel text will be set correctly
      // upon creation so there's nothing to do now.
      return;
    }
    menuitem.removeAttribute("acceltext");
  },

  /**
   * Change the pref that will trigger a call to setPosition
   */
  reversePosition() {
    Services.prefs.setBoolPref(this.POSITION_START_PREF, !this._positionStart);
  },

  /**
   * Read the positioning pref and position the sidebar and the splitter
   * appropriately within the browser container.
   */
  setPosition() {
    // First reset all ordinals to match DOM ordering.
    let contentArea = document.getElementById("tabbrowser-tabbox");
    let browser = document.getElementById("browser");
    [...browser.children].forEach((node, i, children) => {
      node.style.order = this._positionStart ? i + 1 : children.length - i;
    });
    let sidebarContainer = document.getElementById("sidebar-container");
    let sidebarMain = document.querySelector("sidebar-main");

    // Indicate we've switched ordering to the box
    document.documentElement.toggleAttribute(
      "sidebar-positionend",
      !this._positionStart
    );
    // TODO(bug 2078353): remove (can be superseded by the :root one).
    this._box.toggleAttribute("sidebar-positionend", !this._positionStart);
    sidebarMain.toggleAttribute("sidebar-positionend", !this._positionStart);
    // The launcher reads the position to place the Customize button.
    sidebarMain.requestUpdate?.();
    contentArea.toggleAttribute("sidebar-positionend", !this._positionStart);
    sidebarContainer.toggleAttribute(
      "sidebar-positionend",
      !this._positionStart
    );
    this.toolbarButton &&
      this.toolbarButton.toggleAttribute(
        "sidebar-positionend",
        !this._positionStart
      );

    this.panelHeader.hideSwitcher?.();

    let content = SidebarController.browser.contentWindow;
    if (content && content.updatePosition) {
      content.updatePosition();
    }
  },

  /**
   * Read sidebar state from another window.
   *
   * @param {Window} sourceWindow - Window to use as a source for sidebar state.
   * @returns {object|null|undefined} The source window's state when available.
   */
  getAdoptedStateFromWindow(sourceWindow) {
    // If the opener had a sidebar, open the same sidebar in our window.
    // The opener can be the hidden window too, if we're coming from the state
    // where no windows are open, and the hidden window has no sidebar box.
    let sourceController = sourceWindow.SidebarController;
    if (!sourceController || !sourceController._box) {
      // no source UI or no _box means we also can't adopt the state.
      return null;
    }

    return sourceController.getUIState();
  },

  /**
   * If loading a sidebar was delayed on startup, start the load now.
   */
  async startDelayedLoad() {
    if (this.inSingleTabWindow) {
      this._state.applyLauncherVisibility();
      this._initDeferred.resolve();
      return;
    }

    let sourceWindow = window.opener;
    // No source window means this is the initial window.  If we're being
    // opened from another window, check that it is one we might open a sidebar
    // for.
    if (sourceWindow) {
      if (sourceWindow.closed || sourceWindow.location.protocol != "chrome:") {
        this._initDeferred.resolve();
        return;
      }
      // Case: opened from a chrome window — adopt state from opener.
      let stateToApply = this.getAdoptedStateFromWindow(sourceWindow);
      if (stateToApply) {
        await this.updateUIState(stateToApply);
        this._initDeferred.resolve();
        return;
      }
    }

    // Case: SessionStore has handed us state via restoreSidebar. The
    // sessionstore-single-window-restored observer will resolve
    // _initDeferred once SessionStore has finished applying it.
    if (this._sessionRestoreStateReceived) {
      return;
    }

    // Case: SessionStore already finished restoring us before startDelayedLoad
    // ran (single-window startup, session restore slot-fill).
    if (this._initialUIStateUpdated) {
      this._initDeferred.resolve();
      return;
    }

    // Case: no upstream source. Load backup state as fallback.
    const backupState = this.SidebarManager.getBackupState();

    // If we're not adopting settings from a parent window, set them now.
    let wasOpen = this._box.getAttribute("checked");
    if (wasOpen) {
      let commandID = this._state.command;

      if (wasOpen && commandID && this.sidebars.has(commandID)) {
        this.showInitially(commandID);
      } else {
        this._box.removeAttribute("checked");
        // Update the state, because the element it
        // refers to no longer exists, so we should assume this sidebar
        // panel has been uninstalled. (249883)
        this._state.command = "";
        // On a startup in which the startup cache was invalidated (e.g. app update)
        // extensions will not be started prior to delayedLoad, thus the
        // sidebarcommand element will not exist yet.  Store the commandID so
        // extensions may reopen if necessary.  A startup cache invalidation
        // can be forced (for testing) by deleting compatibility.ini from the
        // profile.
        this.lastOpenedId = commandID;
      }
    }
    await this.updateUIState(backupState);
    this._initDeferred.resolve();
  },

  /**
   * Fire a "SidebarShown" event on the sidebar to give any interested parties
   * a chance to update the button or whatever.
   */
  _fireShowEvent() {
    let event = new CustomEvent("SidebarShown", { bubbles: true });
    this._box.dispatchEvent(event);
  },

  /**
   * Report the current browser width to Glean, and store it internally.
   */
  _recordBrowserSize() {
    this._browserWidth = this.browser.getBoundingClientRect().width;
    Glean.sidebar.width.set(this._browserWidth);
    this._splitterAriaUpdateTask.arm();
  },

  /**
   * Update the `aria-valuemin`, `aria-valuemax`, and `aria-valuenow`
   * attributes of the panel splitter to account for resizes and state changes.
   */
  _updateSplitterAriaAttributes() {
    const splitter = this._splitter;
    if (!this._state.panelOpen) {
      splitter.removeAttribute("aria-valuemin");
      splitter.removeAttribute("aria-valuemax");
      splitter.removeAttribute("aria-valuenow");
      return;
    }
    const style = window.getComputedStyle(this._box);
    const minWidth = parseFloat(style.minWidth);
    const maxWidth = parseFloat(style.maxWidth);
    const currentWidth =
      this._state.panelWidth ??
      window.windowUtils.getBoundsWithoutFlushing(this._box).width;

    splitter.setAttribute("aria-valuemin", Math.round(minWidth));
    splitter.setAttribute("aria-valuemax", Math.round(maxWidth));
    splitter.setAttribute("aria-valuenow", Math.round(currentWidth));
  },

  /**
   * Fire a "SidebarFocused" event on the sidebar's |window| to give the sidebar
   * a chance to adjust focus as needed. An additional event is needed, because
   * we don't want to focus the sidebar when it's opened on startup or in a new
   * window, only when the user opens the sidebar.
   */
  _fireFocusedEvent() {
    let event = new CustomEvent("SidebarFocused", { bubbles: true });
    this.browser.contentWindow.dispatchEvent(event);
  },

  /**
   * True if the sidebar is currently open.
   */
  get isOpen() {
    return this._box ? !this._box.hidden : false;
  },

  /**
   * The ID of the current sidebar.
   */
  get currentID() {
    return this.isOpen ? this._state.command : "";
  },

  get launcherVisible() {
    return this._state?.launcherVisible;
  },

  /**
   * Toggle the visibility of the sidebar. If the sidebar is hidden or is open
   * with a different commandID, then the sidebar will be opened using the
   * specified commandID. Otherwise the sidebar will be hidden.
   *
   * @param  {string}  commandID     ID of the sidebar.
   * @param  {DOMNode} [triggerNode] Node, usually a button, that triggered the
   *                                 visibility toggling of the sidebar.
   * @returns {Promise}
   */
  toggle(commandID = this.lastOpenedId, triggerNode) {
    if (
      CustomizationHandler.isCustomizing() ||
      CustomizationHandler.isExitingCustomizeMode
    ) {
      return Promise.resolve();
    }
    // First priority for a default value is this.lastOpenedId which is set during show()
    // and not reset in hide(), unlike currentID. If show() hasn't been called and we don't
    // have a persisted command either, or the command doesn't exist anymore, then
    // fallback to a default sidebar.
    if (!commandID) {
      commandID = this._state.command;
    }
    if (!commandID || !this.sidebars.has(commandID)) {
      if (this.sidebars.size) {
        commandID = this.sidebars.keys().next().value;
      } else {
        commandID = this.DEFAULT_SIDEBAR_ID;
      }
    }

    if (this.isOpen && commandID == this.currentID) {
      // In horizontal "hide-launcher" mode there is no launcher to return to, so
      // keep the panel remembered (dismissPanel: false) like the toolbar button
      // and close button do, rather than revealing the launcher.
      return this._maybeAnimate(() => {
        this.hide({
          triggerNode,
          dismissPanel: !this._state.launcherHiddenWithPanel,
        });
        this.updateToolbarButton();
      });
    }

    return this._showAnimated(commandID, triggerNode);
  },

  /**
   * Show the sidebar within a view transition, without holding the transition
   * until the panel's document has loaded.
   *
   * @param {string}  commandID
   * @param {DOMNode} [triggerNode]
   * @returns {Promise<boolean>}
   */
  async _showAnimated(commandID, triggerNode) {
    let shown = false;
    await this._maybeAnimate(() => {
      shown = this.show(commandID, triggerNode);
    });
    return shown;
  },

  /**
   * Wait for Lit updates and any ongoing view transition to complete.
   *
   * @returns {Promise}
   */
  async waitUntilStable() {
    const tasks = [this.sidebarMain.updateComplete];
    // A transition can't finish until its update callback has, so don't wait
    // on it from inside that callback.
    if (this._viewTransitionPromise && !this._inViewTransitionUpdate) {
      tasks.push(this._viewTransitionPromise);
    }
    return Promise.allSettled(tasks);
  },

  /**
   * Handle the keyboard or sidebar-button command to toggle the sidebar state
   */
  async handleToolbarButtonClick() {
    if (this.inSingleTabWindow || this.uninitializing) {
      return;
    }

    const initialExpandedValue = this._state.launcherExpanded;

    // What toggle means depends on the sidebar.visibility pref: where the
    // launcher always shows there is nothing to toggle but its expanded state.
    const expandOnToggle = this._state.toolbarButtonTogglesExpanded;

    // when the launcher is toggled open by the user, we disable expand-on-hover interactions.
    if (this.sidebarVisibility === "expand-on-hover") {
      await this.toggleExpandOnHover(initialExpandedValue);
    }

    const update = () => {
      if (expandOnToggle) {
        // just expand/collapse the launcher
        this._state.launcherExpanded = !initialExpandedValue;
        this.updateToolbarButton();
        return;
      }

      if (this._state.launcherHiddenWithPanel) {
        // Horizontal-tabs "hide sidebar" mode: the launcher stays hidden and
        // the toolbar button toggles only the panel, preserving the last panel
        // so it re-opens.
        if (this.isOpen) {
          this.hide({ dismissPanel: false });
        } else {
          let commandID = this._state.command || this.lastOpenedId;
          if (!commandID || !this.sidebars.has(commandID)) {
            commandID = this.sidebars.keys().next().value;
          }
          this.show(commandID);
        }
        this.updateToolbarButton();
        return;
      }

      const shouldShowLauncher = !this._state.launcherVisible;
      // show/hide the launcher
      this._state.userLauncherVisible = shouldShowLauncher;
      if (this._state.launcherExpandable) {
        this._state.launcherExpanded = shouldShowLauncher;
      }
      this.updateToolbarButton();
      if (shouldShowLauncher && !this.isOpen && this._state.command) {
        // Nothing is open, so bring back the panel the launcher last had. A
        // panel that is already open is left alone: revealing the launcher only
        // changes the launcher.
        this.show(this._state.command);
      } else if (!shouldShowLauncher) {
        // hide the open panel. It will re-open next time as we don't change the command value
        this.hide({ dismissPanel: false });
      }
    };
    await this._maybeAnimate(update);
  },

  /**
   * Update `checked` state and tooltip text of the toolbar button.
   */
  updateToolbarButton(toolbarButton = this.toolbarButton) {
    if (!toolbarButton || this.inSingleTabWindow) {
      return;
    }
    let sidebarToggleKey = document.getElementById("toggleSidebarKb");
    const shortcut = ShortcutUtils.prettifyShortcut(sidebarToggleKey);
    toolbarButton.dataset.l10nArgs = JSON.stringify({ shortcut });
    // we need to use the pref rather than SidebarController's getter here
    // as the getter might not have the new value yet
    const isVerticalTabs = Services.prefs.getBoolPref("sidebar.verticalTabs");
    if (isVerticalTabs) {
      toolbarButton.toggleAttribute("expanded", this.sidebarMain.expanded);
    } else {
      toolbarButton.toggleAttribute("expanded", false);
    }

    switch (this.sidebarVisibility) {
      case "always-show":
      case "expand-on-hover": {
        // Vertical tabs: the toolbar button controls the expanded state.
        const isExpanded = this.sidebarMain.expanded;
        toolbarButton.checked = isExpanded;
        toolbarButton.dataset.l10nId = isExpanded
          ? "sidebar-widget-collapse-sidebar2"
          : "sidebar-widget-expand-sidebar2";
        break;
      }
      case "hide-sidebar": {
        // Vertical tabs: the toolbar button controls the launcher's hidden
        // state.
        const isVisible = !this.sidebarContainer.hidden;
        toolbarButton.checked = isVisible;
        toolbarButton.dataset.l10nId = isVisible
          ? "sidebar-widget-hide-sidebar2"
          : "sidebar-widget-show-sidebar2";
        break;
      }
      case "hide-on-close": {
        // Horizontal default: the button shows/hides the collapsed launcher
        // and, as before, is never highlighted in horizontal mode.
        const isVisible = !this.sidebarContainer.hidden;
        toolbarButton.checked = false;
        toolbarButton.dataset.l10nId = isVisible
          ? "sidebar-widget-hide-sidebar2"
          : "sidebar-widget-show-sidebar2";
        break;
      }
      case "hide-launcher": {
        // Horizontal switcher-only: the launcher stays hidden and the button
        // controls the panel's open state.
        const isVisible = this.isOpen;
        toolbarButton.checked = isVisible;
        toolbarButton.dataset.l10nId = isVisible
          ? "sidebar-widget-hide-sidebar2"
          : "sidebar-widget-show-sidebar2";
        break;
      }
    }
  },

  _isMenuPopupOpen() {
    for (const popup of this._openPopups) {
      if (popup.state !== "open" && popup.state !== "showing") {
        this._openPopups.delete(popup);
      }
    }
    return this._openPopups.size > 0;
  },

  /**
   * Re-evaluate hover state and expand or collapse the launcher to match. Used
   * to recover transitions that were ignored while suppressed (during an
   * animation or while a popup was open).
   */
  _reconcileHoverState() {
    if (this._activeViewTransition || this._isMenuPopupOpen()) {
      return;
    }
    let isHovered = this._checkIsHoveredOverLauncher();
    if (isHovered && !this._state.launcherExpanded) {
      this.onMouseEnter();
    } else if (!isHovered && this._state.launcherExpanded) {
      this._collapseLauncher();
    }
  },

  /**
   * Enable the splitter which can be used to resize the launcher.
   */
  _enableLauncherDragging() {
    if (this._launcherDropHandler) {
      // Already set up observers and handler.
      return;
    }
    if (!this._panelResizeObserver) {
      this._panelResizeObserver = new ResizeObserver(
        ([entry]) =>
          (this._state.panelWidth = entry.borderBoxSize[0].inlineSize)
      );
    }
    this._panelResizeObserver.observe(this._box);

    this._launcherDropHandler = () => {
      this._state.launcherDragActive = false;
      this.updatePinnedTabsHeightOnResize();
    };
    this._launcherSplitter.addEventListener(
      "command",
      this._launcherDropHandler
    );
  },

  /**
   * Enable the splitter which can be used to resize the pinned tabs container.
   */
  _enablePinnedTabsSplitterDragging() {
    if (!this._pinnedTabsSplitter.hidden) {
      // Already showing the launcher splitter with observers connected.
      // Nothing to do.
      return;
    }
    this._pinnedTabsResizeObserver = new ResizeObserver(() => {
      if (this.isPinnedTabsDragging) {
        this._state.pinnedTabsDragActive = true;
      }
    });

    this._itemsWrapperResizeObserver = new ResizeObserver(async ([entry]) => {
      await window.promiseDocumentFlushed(() => {
        requestAnimationFrame(() => {
          if (this._pinnedTabsContainer.hasAttribute("dragActive")) {
            return;
          }
          // Only respond to WIDTH changes (sidebar being resized wider/narrower).
          // Ignoring height changes prevents an infinite resize loop.
          const newWidth = entry.contentBoxSize[0].inlineSize;
          if (newWidth === this._pinnedTabsItemsWrapperWidth) {
            return;
          }
          this._pinnedTabsItemsWrapperWidth = newWidth;
          this.updatePinnedTabsHeightOnResize();
        });
      });
    });
    this._pinnedTabsResizeObserver.observe(this._pinnedTabsContainer);
    this._itemsWrapperResizeObserver.observe(this._pinnedTabsItemsWrapper);

    this._pinnedTabsDropHandler = () =>
      (this._state.pinnedTabsDragActive = false);
    this._pinnedTabsSplitter.addEventListener(
      "command",
      this._pinnedTabsDropHandler
    );

    this._pinnedTabsSplitter.hidden = false;
  },

  /**
   * Disable the launcher splitter and remove any active observers.
   */
  _disableLauncherDragging() {
    if (this._panelResizeObserver) {
      this._panelResizeObserver.disconnect();
    }
    this._launcherSplitter.removeEventListener(
      "command",
      this._launcherDropHandler
    );
    delete this._launcherDropHandler;
  },

  /**
   * Disable the pinned tabs splitter and remove any active observers.
   */
  _disablePinnedTabsDragging() {
    if (this._pinnedTabsResizeObserver) {
      this._pinnedTabsResizeObserver.disconnect();
    }
    if (this._itemsWrapperResizeObserver) {
      this._itemsWrapperResizeObserver.disconnect();
    }
    if (this._pinnedTabsSplitter) {
      this._pinnedTabsSplitter.hidden = true;
    }
  },

  _loadSidebarExtension(commandID) {
    let sidebar = this.sidebars.get(commandID);
    if (typeof sidebar?.onload === "function") {
      sidebar.onload();
    }
  },

  updatePinnedTabsHeightOnResize() {
    // Skip during any splitter drag to avoid flickering.
    if (this.isLauncherDragging || this.isPinnedTabsDragging) {
      return;
    }

    if (!this._pinnedTabsContainer.childElementCount) {
      return;
    }

    this._state.updatePinnedTabsHeight();
  },

  async updatePinnedTabsHeightAfterReflow() {
    if (!this.sidebarVerticalTabsEnabled || !this._pinnedTabsContainer) {
      return;
    }
    await window.promiseDocumentFlushed(() => {});
    if (!this.uninitializing) {
      this.updatePinnedTabsHeightOnResize();
    }
  },

  /**
   * Refresh extension launcher items from the pinned extension preference
   */
  refreshExtensionPins() {
    let changed = false;
    const unpinnedIds = new Set(this.unpinnedExtensionIds);
    this.extensionItems.forEach(extension => {
      const expected = unpinnedIds.has(extension.extensionId);
      if (extension.disabled != expected) {
        extension.disabled = expected;
        changed = true;
      }
    });
    if (changed) {
      window.dispatchEvent(new CustomEvent("SidebarItemChanged"));
    }
  },

  /**
   * Toggle whether an extension has a launcher button
   *
   * @param {string} commandID
   */
  toggleExtensionPin(commandID) {
    const extension = this.extensionItems.get(commandID);
    extension.disabled = !extension.disabled;

    if (!extension.disabled) {
      // Place a newly pinned extension at the end of the launcher
      this.extensionItems.delete(commandID);
      this.extensionItems.set(commandID, extension);
    }

    this.SidebarManager.setExtensionPinned(
      extension.extensionId,
      !extension.disabled
    );

    window.dispatchEvent(new CustomEvent("SidebarItemChanged"));
  },

  addOrUpdateExtension(commandID, extension) {
    if (this.inSingleTabWindow) {
      return;
    }
    if (this.extensionItems.has(commandID)) {
      // Update existing extension
      let extensionToUpdate = this.extensionItems.get(commandID);
      extensionToUpdate.iconUrl = extension.iconUrl;
      extensionToUpdate.tooltiptext = extension.label;
      window.dispatchEvent(new CustomEvent("SidebarItemChanged"));
    } else {
      // Add new extension
      this.extensionItems.set(commandID, {
        view: commandID,
        extensionId: extension.extensionId,
        iconUrl: extension.iconUrl,
        tooltiptext: extension.label,
        disabled: this.unpinnedExtensionIds.includes(extension.extensionId),
      });
      window.dispatchEvent(new CustomEvent("SidebarItemAdded"));
    }
  },

  /**
   * Add menu items for a browser extension. Add the extension to the
   * `sidebars` map.
   *
   * @param {string} commandID
   * @param {object} props
   */
  registerExtension(commandID, props) {
    const sidebar = {
      title: props.title,
      url: "chrome://browser/content/webext-panels.xhtml",
      menuId: props.menuId,
      keyId: `ext-key-id-${commandID}`,
      label: props.title,
      iconUrl: props.iconUrl,
      classAttribute: "menuitem-iconic webextension-menuitem",
      // The following properties are specific to extensions
      extensionId: props.extensionId,
      panel: props.panel,
      onload: props.onload,
    };
    this.sidebars.set(commandID, sidebar);

    // Insert a menuitem for View->Show Sidebars.
    const menuitem = this.createMenuItem(commandID, sidebar);
    document.getElementById("viewSidebarMenu").appendChild(menuitem);
    this.addOrUpdateExtension(commandID, sidebar);

    this._setExtensionAttributes(
      commandID,
      { iconUrl: props.iconUrl, label: props.title, panel: props.panel },
      sidebar
    );
  },

  /**
   * Create a menu item for the View>Sidebars submenu in the menubar.
   *
   * @param {string} commandID
   * @param {object} sidebar
   * @returns {Element}
   */
  createMenuItem(commandID, sidebar) {
    const menuitem = document.createXULElement("menuitem");
    menuitem.setAttribute("id", sidebar.menuId);
    menuitem.setAttribute("type", "checkbox");
    // Some menu items get checkbox type removed, so should show the sidebar
    menuitem.addEventListener("command", () =>
      this[menuitem.hasAttribute("type") ? "toggle" : "show"](commandID)
    );
    if (sidebar.classAttribute) {
      menuitem.setAttribute("class", sidebar.classAttribute);
    }
    if (sidebar.keyId) {
      menuitem.setAttribute("key", sidebar.keyId);
    }
    if (sidebar.menuL10nId) {
      menuitem.dataset.l10nId = sidebar.menuL10nId;
    }
    if (this.inSingleTabWindow) {
      menuitem.setAttribute("disabled", "true");
    }
    return menuitem;
  },

  /**
   * Update attributes on all existing menu items for a browser extension.
   *
   * @param {string} commandID
   * @param {object} attributes
   * @param {string} attributes.iconUrl
   * @param {string} attributes.label
   * @param {string} attributes.panel
   */
  setExtensionAttributes(commandID, attributes) {
    const sidebar = this.sidebars.get(commandID);
    this._setExtensionAttributes(commandID, attributes, sidebar);
    this.addOrUpdateExtension(commandID, sidebar);
  },

  _setExtensionAttributes(commandID, { iconUrl, label, panel }, sidebar) {
    const needsRefresh = sidebar.panel !== panel;
    sidebar.panel = panel;
    sidebar.iconUrl = iconUrl;
    sidebar.label = label;

    const updateAttributes = el => {
      // TODO Bug 1996762 - Add support for dark-theme sidebar icons
      // --webextension-menuitem-image-dark is used in dark themes
      el.style.setProperty(
        "--webextension-menuitem-image",
        `url("${sidebar.iconUrl}")`
      );
      el.setAttribute("label", sidebar.label);
      el.toggleAttribute("auto-accesskey", true);
    };

    updateAttributes(document.getElementById(sidebar.menuId), sidebar);
    if (this.initialized && this.currentID === commandID) {
      // Update the sidebar title if this extension is the current sidebar.
      if (this.panelHeader) {
        this.panelHeader.heading = label;
      }
      if (this.isOpen && needsRefresh) {
        this.show(commandID);
      }
    }
  },

  /**
   * Retrieve the list of registered browser extensions.
   *
   * @returns {Array}
   */
  getExtensions() {
    const extensions = [];
    for (const [commandID, sidebar] of this.sidebars.entries()) {
      if (Object.hasOwn(sidebar, "extensionId")) {
        const disabled = this.unpinnedExtensionIds.includes(
          sidebar.extensionId
        );

        extensions.push({
          commandID,
          view: commandID,
          extensionId: sidebar.extensionId,
          iconUrl: sidebar.iconUrl,
          tooltiptext: sidebar.label,
          disabled,
        });
      }
    }

    return extensions;
  },

  /**
   * Remove a browser extension.
   *
   * @param {string} commandID
   */
  removeExtension(commandID) {
    if (this.inSingleTabWindow) {
      return;
    }
    const sidebar = this.sidebars.get(commandID);
    if (!sidebar) {
      return;
    }
    if (this.currentID === commandID) {
      // If the extension removal is a update, we don't want to forget this panel.
      // So, let the sidebarAction extension API code remove the lastOpenedId as needed
      this.hide({ dismissPanel: false });
    }
    document.getElementById(sidebar.menuId)?.remove();

    this.sidebars.delete(commandID);
    this.extensionItems.delete(commandID);
    window.dispatchEvent(new CustomEvent("SidebarItemRemoved"));
  },

  /**
   * Check whether a sidebar panel can be shown in the current window.
   *
   * @param {string} commandID
   * @returns {boolean}
   */
  _canShow(commandID) {
    // Extensions without private window access are not in the sidebars map.
    const sidebar = this.sidebars.get(commandID);
    return !!sidebar && !sidebar.transient;
  },

  extensionPopup: null,

  async openExtensionPopup(popup, triggerNode) {
    if (this.inSingleTabWindow) {
      throw new Error("Extension popups require a normal browser window");
    }
    await this.promiseInitialized;
    if (popup.destroyed) {
      return false;
    }
    if (this.isOpen) {
      this.hide({ dismissPanel: false });
      if (this.isOpen) {
        throw new Error("The current sidebar panel cannot be closed");
      }
    }
    const browser = this.browser;
    browser.hidden = true;
    this.extensionPopup = popup;
    this.sidebars.set(popup.id, {
      label: popup.extension.name,
      transient: true,
    });
    this._state.transientCommand = popup.id;
    this._state.panelOpen = true;
    this._box.dispatchEvent(
      new CustomEvent("sidebar-show", { detail: { viewId: popup.id } })
    );
    this.panelHeader.setView(popup.id);
    this.selectMenuItem("");
    this._box.hidden = this._splitter.hidden = false;
    this._box.setAttribute("checked", "true");
    this._box
      .querySelector(".sidebar-browser-stack")
      .appendChild(popup.viewNode);
    this._panelTriggerNode = triggerNode;
    this.updateToolbarButton();
    this._fireShowEvent();
    return true;
  },

  /**
   * Show the sidebar.
   *
   * This wraps the internal method, including a ping to telemetry.
   *
   * @param {string}  commandID     ID of the sidebar to use.
   * @param {DOMNode} [triggerNode] Node, usually a button, that triggered the
   *                                showing of the sidebar.
   * @returns {Promise<boolean>}
   */
  async show(commandID, triggerNode) {
    if (this.uninitializing || this.inSingleTabWindow) {
      return false;
    }
    if (this.extensionPopup?.id === commandID) {
      await this.extensionPopup.focus();
      return true;
    }
    if (this.currentID && commandID !== this.currentID) {
      // If there is currently a panel open, we are about to hide it in order
      // to show another one, so record a "hide" event on the current panel.
      this._recordPanelToggle(this.currentID, false);
    }
    this._recordPanelToggle(commandID, true);

    if (!this._canShow(commandID)) {
      return false;
    }
    return this._show(commandID, () => {
      this._loadSidebarExtension(commandID);

      if (triggerNode) {
        updateToggleControlLabel(triggerNode);
      }
      this._panelTriggerNode = triggerNode;
      this.updateToolbarButton();

      this._fireFocusedEvent();
    });
  },

  /**
   * Show the sidebar during initialization without moving focus.
   *
   * @param {string} commandID ID of the sidebar.
   * @returns {Promise<boolean>}
   */
  async showInitially(commandID) {
    if (this.uninitializing || this.inSingleTabWindow) {
      return false;
    }
    this._recordPanelToggle(commandID, true);

    if (!this._canShow(commandID)) {
      return false;
    }
    return this._show(commandID, () => this._loadSidebarExtension(commandID));
  },

  _cancelPanelLoad() {
    this._panelLoadController?.abort();
    this._panelLoadController = null;
  },

  /**
   * Load a registered sidebar panel and update its visible state.
   *
   * @param {string} commandID ID of the sidebar.
   * @param {Function} onLoaded Called while the loaded panel is still current.
   * @returns {Promise<boolean>} Whether the panel finished opening.
   */
  async _show(commandID, onLoaded) {
    if (this.extensionPopup) {
      this.hide();
    }
    this._cancelPanelLoad();
    const loading = new AbortController();
    this._panelLoadController = loading;
    const { signal } = loading;
    let timerID;
    try {
      this._state.panelOpen = true;
      this._box.dispatchEvent(
        new CustomEvent("sidebar-show", { detail: { viewId: commandID } })
      );
      if (signal.aborted) {
        return false;
      }
      this.panelHeader.setView(commandID);
      this.selectMenuItem(commandID);
      this._box.hidden = this._splitter.hidden = false;
      this._box.setAttribute("checked", "true");
      this._state.command = commandID;
      this.lastOpenedId = commandID;

      const browser = this.browser;
      const { url } = this.sidebars.get(commandID);
      if (
        browser.contentDocument.location.href === url &&
        browser.contentDocument.readyState === "complete"
      ) {
        browser.setAttribute("src", url);
      } else {
        await new Promise(resolve => {
          signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timerID);
              resolve();
            },
            { once: true }
          );
          const onLoad = event => {
            if (event.target !== browser.contentDocument) {
              return;
            }
            browser.removeEventListener("load", onLoad, true);
            // Let the capturing load event reach the panel's other listeners.
            timerID = setTimeout(resolve, 0);
          };
          browser.addEventListener("load", onLoad, { capture: true, signal });
          browser.setAttribute("src", url);
        });
      }
      if (signal.aborted) {
        return false;
      }
      this._fireShowEvent();
      if (signal.aborted) {
        return false;
      }
      this._recordBrowserSize();
      // Keep extension loading and focus after the shown event.
      await Promise.resolve();
      if (signal.aborted) {
        return false;
      }
      onLoaded();
      return true;
    } finally {
      clearTimeout(timerID);
      loading.abort();
      if (this._panelLoadController === loading) {
        this._panelLoadController = null;
      }
    }
  },

  /**
   * Hide the sidebar.
   *
   * @param {object} options - Parameter object.
   * @param {DOMNode} options.triggerNode - Node, usually a button, that triggered the
   *                                        hiding of the sidebar.
   * @param {boolean} options.dismissPanel - Only close the panel or close the whole sidebar (the default.)
   * @param {boolean} options.restoreFocus - Return focus to the control that opened the panel.
   */
  hide({ triggerNode, dismissPanel = true, restoreFocus = false } = {}) {
    this._cancelPanelLoad();
    if (!this.isOpen) {
      return;
    }

    this.panelHeader.hideSwitcher?.();
    this._recordPanelToggle(this.currentID, false);
    this._state.panelOpen = false;
    const popup = this.extensionPopup;
    if (popup) {
      this._state.transientCommand = "";
      this.extensionPopup = null;
      this.sidebars.delete(popup.id);
      this._browser.hidden = false;
      popup.destroy();
    } else if (dismissPanel) {
      // The user is explicitly closing this panel so we don't want it to
      // automatically re-open next time the sidebar is shown
      this._state.command = "";
      this.lastOpenedId = null;
    }

    this._box.dispatchEvent(new CustomEvent("sidebar-hide"));
    this.selectMenuItem("");

    // Replace the document currently displayed in the sidebar with about:blank
    // so that we can free memory by unloading the page. We need to explicitly
    // create a new content viewer because the old one doesn't get destroyed
    // until about:blank has loaded (which does not happen as long as the
    // element is hidden).
    if (!popup) {
      this.browser.setAttribute("src", "about:blank");
      this.browser.docShell?.createAboutBlankDocumentViewer(null, null);
    }

    this._box.removeAttribute("checked");
    this._box.hidden = this._splitter.hidden = true;
    this._splitterAriaUpdateTask.arm();

    let isFocusRestored = false;
    if (restoreFocus) {
      if (this._panelTriggerNode?.isConnected) {
        this._panelTriggerNode.focus();
        isFocusRestored =
          this._panelTriggerNode.getRootNode().activeElement ===
          this._panelTriggerNode;
      }
      if (!isFocusRestored && this.launcherVisible) {
        isFocusRestored = this.sidebarMain.focusButtonGroup();
      }
    }
    if (!isFocusRestored && !window.closed && !this.uninitializing) {
      gBrowser.selectedBrowser.focus();
    }
    if (triggerNode) {
      updateToggleControlLabel(triggerNode);
    }
    this._panelTriggerNode = null;
    this.updateToolbarButton();
  },

  /**
   * Record to Glean when any of the sidebar panels is loaded or unloaded.
   *
   * @param {string} commandID
   * @param {boolean} opened
   */
  _recordPanelToggle(commandID, opened) {
    const sidebar = this.sidebars.get(commandID);
    if (!sidebar) {
      return;
    }
    const isExtension = Object.hasOwn(sidebar, "extensionId");
    const version = "new";
    if (isExtension) {
      const addonId = sidebar.extensionId;
      const addonName = WebExtensionPolicy.getByID(addonId)?.name;
      Glean.extension.sidebarToggle.record({
        opened,
        version,
        addon_id: AMTelemetry.getTrimmedString(addonId),
        addon_name: addonName && AMTelemetry.getTrimmedString(addonName),
      });
    } else if (sidebar.gleanEvent) {
      sidebar.gleanEvent.record({ opened });
    }
  },

  /**
   * Use MousePosTracker to manually check for hover state over launcher
   */
  _checkIsHoveredOverLauncher() {
    // Manually check mouse position
    let isHovered;
    MousePosTracker._callListener({
      onMouseEnter: () => (isHovered = true),
      onMouseLeave: () => (isHovered = false),
      getMouseTargetRect: () => this.getMouseTargetRect(),
    });
    return isHovered;
  },

  /**
   * Record to Glean when any of the sidebar icons are clicked.
   *
   * @param {string} commandID - Command ID of the icon.
   * @param {boolean} expanded - Whether the sidebar was expanded when clicked.
   */
  recordIconClick(commandID, expanded) {
    const sidebar = this.sidebars.get(commandID);
    const isExtension = sidebar && Object.hasOwn(sidebar, "extensionId");
    if (isExtension) {
      const addonId = sidebar.extensionId;
      Glean.sidebar.addonIconClick.record({
        sidebar_open: expanded,
        addon_id: AMTelemetry.getTrimmedString(addonId),
      });
    }
  },

  /**
   * Sets the checked state only on the menu items of the specified sidebar, or
   * none if the argument is an empty string.
   */
  selectMenuItem(commandID) {
    for (let [id, { menuId }] of this.sidebars) {
      let menu = document.getElementById(menuId);
      if (!menu) {
        continue;
      }
      if (id == commandID) {
        menu.setAttribute("checked", "true");
      } else {
        menu.removeAttribute("checked");
      }
    }
  },

  toggleTabstrip() {
    let toVerticalTabs = CustomizableUI.verticalTabsEnabled;
    let tabStrip = gBrowser.tabContainer;
    let arrowScrollbox = tabStrip.arrowScrollbox;
    let currentScrollOrientation = arrowScrollbox.getAttribute("orient");

    if (
      (!toVerticalTabs && currentScrollOrientation !== "vertical") ||
      (toVerticalTabs && currentScrollOrientation === "vertical")
    ) {
      // Nothing to update
      return;
    }

    if (toVerticalTabs) {
      arrowScrollbox.setAttribute("orient", "vertical");
      tabStrip.setAttribute("orient", "vertical");
    } else {
      arrowScrollbox.setAttribute("orient", "horizontal");
      tabStrip.removeAttribute("expanded");
      tabStrip.setAttribute("orient", "horizontal");
    }

    let verticalToolbar = document.getElementById(
      CustomizableUI.AREA_VERTICAL_TABSTRIP
    );
    verticalToolbar.toggleAttribute("visible", toVerticalTabs);
    // Re-render sidebar-main so that templating is updated
    // for proper keyboard navigation for Tools
    this.sidebarMain.requestUpdate();
    if (!toVerticalTabs) {
      // Horizontal tabs have no expanded launcher state. If the visibility pref
      // isn't changing as part of this orientation switch, launcherExpanded
      // won't be updated by its observer, so un-expand the launcher here.
      this._state.launcherExpanded = false;
    }
  },

  /**
   * Run callback as the update of a view transition, if animations are enabled.
   * The callback must not wait on a panel's document load, as rendering is
   * suspended until it resolves.
   *
   * @param {Function} callback
   * @param {string[]} [types]
   *   Transition types that must already apply when the old state is captured.
   * @returns {Promise}
   */
  async _maybeAnimate(callback, types = []) {
    if (this.uninitializing) {
      return undefined;
    }
    if (
      !this._animationEnabled ||
      window.gReduceMotion ||
      this._inViewTransitionUpdate
    ) {
      return callback();
    }
    // Set synchronously, so waitUntilStable() called right after this also
    // waits for a transition that hasn't started yet.
    let promise = this._startViewTransition(callback, types);
    this._viewTransitionPromise = promise;
    try {
      return await promise;
    } finally {
      if (this._viewTransitionPromise == promise) {
        this._viewTransitionPromise = null;
      }
    }
  },

  /**
   * @param {Function} callback
   *   The update callback of the view transition.
   * @param {string[]} types
   *   Types to start the transition with.
   * @returns {Promise}
   *   Resolves once the transition has finished.
   */
  async _startViewTransition(callback, types) {
    await this.sidebarMain.updateComplete;
    if (this.uninitializing) {
      return undefined;
    }
    let wasOpen = this.isOpen;
    let previousID = this.currentID;
    let wasLauncherVisible = this._state.launcherVisible;
    let wasLauncherExpanded = this._state.launcherExpanded;
    let wasContentCornerRounded = this._isContentCornerRounded();
    let transition = document.startViewTransition({
      types,
      update: async () => {
        if (this.uninitializing) {
          return;
        }
        this._inViewTransitionUpdate = true;
        try {
          await callback();
        } finally {
          this._inViewTransitionUpdate = false;
        }
        if (this.uninitializing) {
          return;
        }
        let { launcherVisible, launcherExpanded } = this._state;
        if (launcherExpanded != wasLauncherExpanded) {
          transition.types.add(launcherExpanded ? "expand" : "collapse");
        }
        if (launcherVisible != wasLauncherVisible) {
          transition.types.add(
            launcherVisible ? "launcher-enter" : "launcher-exit"
          );
          transition.types.add(
            launcherVisible ? "launcher-show" : "launcher-hide"
          );
        } else if (launcherVisible && launcherExpanded != wasLauncherExpanded) {
          transition.types.add(
            launcherExpanded ? "launcher-enter" : "launcher-exit"
          );
        }
        if (this.isOpen != wasOpen) {
          transition.types.add(this.isOpen ? "panel-open" : "panel-close");
        } else if (this.isOpen && this.currentID != previousID) {
          transition.types.add("panel-switch");
        }
        let contentCornerRounded = this._isContentCornerRounded();
        if (contentCornerRounded != wasContentCornerRounded) {
          transition.types.add(
            contentCornerRounded
              ? "content-corner-round"
              : "content-corner-square"
          );
          // View transition pseudo-elements inherit from the root.
          document.documentElement.style.setProperty(
            "--sidebar-content-separator-color",
            getComputedStyle(this.contentArea).getPropertyValue(
              "--chrome-content-separator-color"
            )
          );
        }
        await this.sidebarMain.updateComplete;
      },
    });
    this._activeViewTransition = transition;
    // Starting another transition skips this one and rejects its ready promise.
    transition.ready.catch(() => {});
    return transition.finished.finally(() => {
      if (this._activeViewTransition == transition) {
        this._activeViewTransition = null;
        if (this.uninitializing) {
          return;
        }
        document.documentElement.style.removeProperty(
          "--sidebar-content-separator-color"
        );
        if (document.documentElement.hasAttribute("sidebar-expand-on-hover")) {
          this._reconcileHoverState();
        }
      }
    });
  },

  /**
   * Whether content-area.css rounds the corner of the content area that faces
   * the sidebar, which it does while the launcher or a panel is next to it.
   * Split view panels are always rounded.
   *
   * @returns {boolean}
   */
  _isContentCornerRounded() {
    const contentArea = document.getElementById("tabbrowser-tabbox");
    return (
      contentArea.hasAttribute("sidebar-shown") ||
      contentArea.hasAttribute("sidebar-panel-open") ||
      !!gBrowser.selectedBrowser.closest(".split-view-panel")
    );
  },

  debouncedMouseEnter() {
    const contentArea = document.getElementById("tabbrowser-tabbox");
    this._box.toggleAttribute("sidebar-launcher-hovered", true);
    contentArea.toggleAttribute("sidebar-launcher-hovered", true);
    this._maybeAnimate(() => {
      this._state.launcherHoverActive = true;
      this._state.launcherExpanded = true;
    }, ["expand-on-hover"]);
    this._mouseEnterDeferred.resolve();
  },

  _cancelMouseEnter() {
    this.mouseEnterTask?.disarm();
    this._mouseEnterDeferred?.resolve();
  },

  _collapseLauncher() {
    this._cancelMouseEnter();
    const contentArea = document.getElementById("tabbrowser-tabbox");
    this._box.toggleAttribute("sidebar-launcher-hovered", false);
    contentArea.toggleAttribute("sidebar-launcher-hovered", false);
    this._maybeAnimate(() => {
      this._state.launcherHoverActive = false;
      this._state.launcherExpanded = false;
    }, ["expand-on-hover"]);
  },

  collapseOnEscape() {
    if (
      this.sidebarVisibility !== "expand-on-hover" ||
      !this._state.launcherExpanded
    ) {
      return;
    }
    this._escapedWhileHovered = true;
    this._mouseLeftSinceEscape = false;
    this._collapseLauncher();
  },

  onMouseLeave() {
    this._cancelMouseEnter();
    // Ignore hover changes while animating or while a popup is open; the state
    // is reconciled once the animation settles or the popup closes.
    if (this._activeViewTransition || this._isMenuPopupOpen()) {
      return;
    }
    if (this._escapedWhileHovered) {
      this._mouseLeftSinceEscape = true;
      return;
    }
    if (!this._state.launcherExpanded) {
      return;
    }
    this._collapseLauncher();
  },

  onMouseEnter() {
    if (this._state.launcherExpanded) {
      return;
    }
    if (this._activeViewTransition || this._isMenuPopupOpen()) {
      return;
    }
    if (this._escapedWhileHovered) {
      if (this._mouseLeftSinceEscape) {
        this._escapedWhileHovered = false;
        this._mouseLeftSinceEscape = false;
      } else {
        return;
      }
    }
    this._cancelMouseEnter();
    this._mouseEnterDeferred = Promise.withResolvers();
    this.mouseEnterTask = new DeferredTask(
      () => {
        let isHovered = this._checkIsHoveredOverLauncher();
        // Only expand sidebar if mouse is still hovering over sidebar launcher
        if (
          isHovered &&
          !this._activeViewTransition &&
          !this._isMenuPopupOpen()
        ) {
          this.debouncedMouseEnter();
        } else {
          this._cancelMouseEnter();
        }
      },
      this._animationExpandOnHoverDelayDurationMs,
      EXPAND_ON_HOVER_DEBOUNCE_TIMEOUT_MS
    );
    this.mouseEnterTask?.arm();
  },

  get expandOnHoverComplete() {
    return this._mouseEnterDeferred?.promise || Promise.resolve();
  },

  refreshLauncherCollapsedWidth() {
    if (
      !document.documentElement.hasAttribute("sidebar-expand-on-hover") ||
      !this._state
    ) {
      this._launcherCollapsedWidthStale = false;
      return;
    }
    if (this.getUIState()?.launcherExpanded) {
      this._launcherCollapsedWidthStale = true;
      return;
    }
    this._launcherCollapsedWidthStale = false;
    this.setLauncherCollapsedWidth();
  },

  /**
   * Record the launcher's collapsed width, which the content area's
   * compensating margins are derived from while the launcher is expanded and
   * therefore out of flow.
   *
   * The resize observer that drives this watches #sidebar-container, so a burst
   * of resizes (e.g. a uidensity change) starts several overlapping
   * runs, with each awaiting before measuring. Unless every run checks that
   * it is still the most recent one, they can resolve out of order and leave a
   * stale width recorded.
   */
  async setLauncherCollapsedWidth() {
    if (this.uninitializing) {
      return;
    }
    let browserEl = document.getElementById("browser");
    const measurementID = ++this._collapsedWidthMeasurementID;
    if (this.getUIState().launcherExpanded) {
      this._state.launcherExpanded = false;
    }
    await this.waitUntilStable();
    if (measurementID !== this._collapsedWidthMeasurementID) {
      return;
    }
    let collapsedWidth = await window.promiseDocumentFlushed(
      () => this.sidebarContainer.getBoundingClientRect().width
    );

    if (measurementID !== this._collapsedWidthMeasurementID) {
      // A later run superseded us while we were waiting.
      return;
    }
    if (this._state.launcherExpanded) {
      // The launcher expanded again while we were waiting, so what we just
      // measured isn't a collapsed width.
      return;
    }

    browserEl.style.setProperty(
      "--sidebar-launcher-collapsed-width",
      `${collapsedWidth}px`
    );
  },

  getMouseTargetRect() {
    let launcherRect = window.windowUtils.getBoundsWithoutFlushing(
      SidebarController.sidebarMain
    );
    return {
      top: launcherRect.top,
      bottom: launcherRect.bottom,
      left: this._positionStart
        ? launcherRect.left
        : launcherRect.left + LAUNCHER_SPLITTER_WIDTH,
      right: this._positionStart
        ? launcherRect.right - LAUNCHER_SPLITTER_WIDTH
        : launcherRect.right,
    };
  },

  handleEvent(e) {
    switch (e.type) {
      case "popupshown":
        if (e.composedTarget.tagName !== "tooltip") {
          this._openPopups.add(e.composedTarget);
        }
        break;
      case "popuphidden":
        if (e.composedTarget.tagName !== "tooltip") {
          this._openPopups.delete(e.composedTarget);
          this._reconcileHoverState();
        }
        break;
      case "uidensitychanged":
        this.refreshLauncherCollapsedWidth();
        break;
      default:
        break;
    }
  },

  _updateExpandOnHoverDuration() {
    document.documentElement.style.setProperty(
      "--sidebar-expand-on-hover-duration",
      `${this._animationExpandOnHoverDurationMs}ms`
    );
  },

  async toggleExpandOnHover(isEnabled, isDragEnded) {
    if (this.uninitializing) {
      return;
    }
    const toggleID = ++this._expandOnHoverToggleID;
    if (isEnabled) {
      this._updateExpandOnHoverDuration();
    }
    document.documentElement.toggleAttribute(
      "sidebar-expand-on-hover",
      isEnabled
    );
    if (isEnabled) {
      if (!this._state) {
        this._state = new this.SidebarState(this);
      }
      await this.waitUntilStable();
      if (toggleID !== this._expandOnHoverToggleID) {
        // A later call superseded us while we were awaiting. It has already put
        // the attribute and the listeners into its own state, so stop rather
        // than reinstating ours over it.
        return;
      }
      MousePosTracker.addListener(this);
      if (!isDragEnded) {
        await this.setLauncherCollapsedWidth();
        if (toggleID !== this._expandOnHoverToggleID) {
          return;
        }
      }
      document.addEventListener("popupshown", this);
      document.addEventListener("popuphidden", this);
      window.addEventListener("uidensitychanged", this);
      // Reset user-preferred height
      this.sidebarMain.buttonsWrapper.style.height = this._state
        .launcherExpanded
        ? ""
        : "0";
    } else {
      this._stopExpandOnHover();
      this._state.updateToolsHeight();
    }
  },

  _stopExpandOnHover() {
    this._collapsedWidthMeasurementID++;
    this._openPopups.clear();
    MousePosTracker.removeListener(this);
    this._cancelMouseEnter();
    document.removeEventListener("popupshown", this);
    document.removeEventListener("popuphidden", this);
    window.removeEventListener("uidensitychanged", this);
    this._launcherCollapsedWidthStale = false;
  },

  /**
   * Report visibility preference to Glean.
   *
   * @param {string} [value] - The preference value.
   */
  recordVisibilitySetting(value = this.sidebarVisibility) {
    let visibilitySetting = "hide";
    if (value === "always-show") {
      visibilitySetting = "always";
    } else if (value === "expand-on-hover") {
      visibilitySetting = "expand-on-hover";
    }
    Glean.sidebar.displaySettings.set(visibilitySetting);
  },

  /**
   * Report position preference to Glean.
   *
   * @param {boolean} [value] - The preference value.
   */
  recordPositionSetting(value = this._positionStart) {
    Glean.sidebar.positionSettings.set(value !== RTL_UI ? "left" : "right");
  },

  /**
   * Report tabs layout preference to Glean.
   *
   * @param {boolean} [value] - The preference value.
   */
  recordTabsLayoutSetting(value = this.sidebarVerticalTabsEnabled) {
    Glean.sidebar.tabsLayout.set(value ? "vertical" : "horizontal");
  },
};

ChromeUtils.defineESModuleGetters(SidebarController, {
  SidebarManager:
    "moz-src:///browser/components/sidebar/SidebarManager.sys.mjs",
  SidebarState: "moz-src:///browser/components/sidebar/SidebarState.sys.mjs",
});

// Add getters related to the position here, since we will want them
// available for both startDelayedLoad and init.
XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "_positionStart",
  SidebarController.POSITION_START_PREF,
  true,
  (_aPreference, _previousValue, newValue) => {
    if (
      !SidebarController.uninitializing &&
      !SidebarController.inSingleTabWindow
    ) {
      SidebarController.recordPositionSetting(newValue);
      // When the user changes the setting, this runs within their input event,
      // so it animates.
      SidebarController._maybeAnimate(() => {
        SidebarController.setPosition();
      });
    }
  }
);
XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "_animationEnabled",
  "sidebar.animation.enabled",
  true
);
XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "_animationExpandOnHoverDurationMs",
  "sidebar.animation.expand-on-hover.duration-ms",
  200,
  () => SidebarController._updateExpandOnHoverDuration()
);
XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "_animationExpandOnHoverDelayDurationMs",
  "sidebar.animation.expand-on-hover.delay-duration-ms",
  200
);
XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "_unpinnedExtensionIdsPref",
  "sidebar.extensions.unpinned",
  "",
  () => {
    if (
      !SidebarController.inSingleTabWindow &&
      !SidebarController.uninitializing
    ) {
      SidebarController.refreshExtensionPins();
    }
  }
);

XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "sidebarVisibility",
  "sidebar.visibility",
  "always-show",
  (_aPreference, _previousValue, newValue) => {
    if (
      !SidebarController.inSingleTabWindow &&
      !SidebarController.uninitializing
    ) {
      SidebarController.toggleExpandOnHover(newValue === "expand-on-hover");
      SidebarController.recordVisibilitySetting(newValue);
      if (SidebarController._state) {
        SidebarController._state.enterVisibilityMode(newValue);
        SidebarController.updatePinnedTabsHeightAfterReflow();
      }
      SidebarController.updateToolbarButton();
    }
  }
);

XPCOMUtils.defineLazyPreferenceGetter(
  SidebarController,
  "sidebarVerticalTabsEnabled",
  "sidebar.verticalTabs",
  false,
  (_aPreference, _previousValue, newValue) => {
    if (
      !SidebarController.uninitializing &&
      !SidebarController.inSingleTabWindow
    ) {
      SidebarController.recordTabsLayoutSetting(newValue);
      if (newValue) {
        SidebarController._enablePinnedTabsSplitterDragging();
      } else {
        SidebarController._disablePinnedTabsDragging();
      }
      SidebarController._state.updatePinnedTabsHeight();
      SidebarController._state.updateToolsHeight();
      SidebarController.updateToolbarButton();
    }
  }
);
