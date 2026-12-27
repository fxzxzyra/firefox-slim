/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  html,
  ifDefined,
  styleMap,
} from "chrome://global/content/vendor/lit.all.mjs";

import {
  TreeList,
  TreeRow,
} from "chrome://browser/content/firefoxview/tree-list.mjs";

import {
  managementCellTemplate,
  managementColumnWidths,
} from "./management-columns.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUIUtils: "moz-src:///browser/components/places/PlacesUIUtils.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

const TAB_DROP_TYPE = "application/x-moz-tabbrowser-tab";

const DROP_BEFORE = -1;
const DROP_ON = 0;
const DROP_AFTER = 1;

// Matches the legacy bookmarks sidebar tree's drag-hover-to-expand delay,
// which uses LookAndFeel::IntID::TreeOpenDelay (1000ms on all platforms).
const DRAG_HOVER_EXPAND_DELAY_MS = 1000;

let activeDropList = null;

/**
 * A row in the bookmarks tree.
 *
 * @typedef {object} BookmarkItem
 *
 * @property {string} guid
 * @property {?string} bookmarkGuid - Persisted bookmark identity, absent for virtual query results.
 * @property {string} [tagName] - Tag membership represented by this row.
 * @property {string} title
 * @property {string} [uri]
 * @property {string} [url]
 * @property {string} [icon]
 * @property {number} type
 * @property {BookmarkItem[]} [children]
 * @property {boolean} [isPlaceContainer]
 * @property {boolean} [isTagContainer]
 * @property {boolean} [isTagsRoot]
 */

export class BookmarkList extends TreeList {
  static properties = {
    ...TreeList.properties,
    expandedFolderGuids: { type: Object },
    readOnly: { type: Boolean },
    viewSorted: { type: Boolean },
    managementColumns: { type: Array, attribute: false },
    folderGuid: { type: String },
    tagName: { type: String },
    cutGuids: { type: Object },
  };

  #draggedGuid = null;
  #dropTarget = null;
  #hoverFolderGuid = null;
  #hoverFolderTimer = null;

  constructor() {
    super();
    this.bookmarksContext = true;
    this.expandedFolderGuids = new Set();
    // Lists without a folder or tag target cannot accept drops.
    this.readOnly = false;
    this.folderGuid = null;
    this.tagName = null;
    this.cutGuids = new Set();
    this.getItemHeight = (item, h) => this.#itemHeightGetter(item, h);
  }

  #containingDetails = null;
  #onContainingDetailsToggle = () => {
    if (this.#containingDetails?.open) {
      // The inner <virtual-list> was first observed by its IntersectionObserver
      // while the containing <details> had no layout box, so it never flipped
      // its `isVisible` flag and skipped rendering rows. Re-observe now that
      // the details has opened and a layout box exists.
      this.shadowRoot
        ?.querySelector("virtual-list")
        ?.triggerIntersectionObserver();
    } else {
      this.treeView.clearSelectionForList(this);
    }
  };

  connectedCallback() {
    super.connectedCallback();
    this.#containingDetails = this.closest("details");
    this.#containingDetails?.addEventListener(
      "toggle",
      this.#onContainingDetailsToggle
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#containingDetails?.removeEventListener(
      "toggle",
      this.#onContainingDetailsToggle
    );
    this.#containingDetails = null;
    this.#clearHoverFolderExpand();
  }

  /**
   * Find the rendered nested `<bookmark-list>` for a folder guid.
   * Returns null if the folder isn't currently rendered (e.g. virtual-list
   * has it scrolled out of view).
   *
   * @param {string} guid
   * @returns {BookmarkList}
   */
  findSublistForGuid(guid) {
    const folder = this.shadowRoot.querySelector(
      `summary[data-guid="${CSS.escape(guid)}"]`
    );
    return folder?.parentElement?.querySelector("bookmark-list");
  }

  /**
   * Force the virtual-list chunk holding an item to render, so the item's row
   * exists in the DOM even while it is scrolled out of view. Sublists are
   * otherwise only rendered once they intersect the viewport, which leaves
   * items in a long list unreachable until the user scrolls to them.
   *
   * @param {string} guid
   * @returns {Promise<boolean>} False if this list has no item with that guid.
   *   The lists render from a snapshot of the bookmarks tree, so a folder that
   *   Places reports in a path can be absent from them; a caller walking that
   *   path uses this to learn it can't descend any further.
   */
  async renderItemForGuid(guid) {
    const index = this.tabItems?.findIndex(item => item.guid === guid) ?? -1;
    if (index < 0) {
      return false;
    }
    // A nested list is created by its parent list's render, so on the first
    // call it hasn't rendered its own shadow root yet and the <virtual-list>
    // queried below is still missing. That's also why the null check on it
    // can't move any higher.
    await this.updateComplete;
    const virtualList = this.rootVirtualListEl;
    if (!virtualList) {
      return false;
    }
    // A list that has never intersected the viewport renders no chunks at all,
    // so make it render them before asking for the one holding the item.
    virtualList.isVisible = true;
    await virtualList.updateComplete;
    const subList = virtualList.getSubListForItem(index);
    if (!subList) {
      return false;
    }
    subList.isVisible = true;
    await subList.updateComplete;
    return true;
  }

  willUpdate(changes) {
    super.willUpdate(changes);
    if (changes.has("managementColumns")) {
      this.toggleAttribute("management-view", !!this.managementColumns?.length);
    }
    if (changes.has("expandedFolderGuids")) {
      // Reassign to a new function reference so Lit detects the change and
      // propagates it to sublists, causing them to reset their cached heights.
      this.getItemHeight = (item, h) => this.#itemHeightGetter(item, h);
    }
  }

  updated(changes) {
    super.updated(changes);
    if (changes.has("viewSorted")) {
      this.#cleanupIndicator();
      this.#dropTarget = null;
    }
    if (changes.has("cutGuids") && this.rootVirtualListEl) {
      this.requestVirtualListUpdate();
    }
  }

  /**
   * Calculates a bookmark item's height, including visible descendants.
   *
   * @param {BookmarkItem} item
   * @param {number} defaultHeight
   * @returns {number}
   */
  #itemHeightGetter = (item, defaultHeight) => {
    if (!item.children || !this.expandedFolderGuids.has(item.guid)) {
      return defaultHeight;
    }
    return item.children.reduce(
      (sum, child) => sum + this.#itemHeightGetter(child, defaultHeight),
      defaultHeight
    );
  };

  static queries = {
    ...TreeList.queries,
    rowEls: { all: "bookmark-row" },
    folderEls: { all: "details" },
    folderLabelEl: ".bookmark-folder-label",
  };

  /**
   * Renders a bookmark item as a row, folder, or separator.
   *
   * Folders deliberately have no explicit aria-expanded: the summary's expanded
   * state comes from its details element, and an attribute updated by a later
   * render would briefly contradict it when a folder collapses.
   *
   * @param {BookmarkItem} tabItem
   * @param {number} i
   * @returns {TemplateResult}
   */
  itemTemplate = (tabItem, i) => {
    const tabIndex = this.treeView?.isActiveNode(this, tabItem.guid) ? 0 : -1;
    if (!tabItem.url && !tabItem.children) {
      return html`<div
        class="bookmark-separator"
        ?cutting=${this.cutGuids.has(tabItem.bookmarkGuid)}
        draggable="true"
        role="treeitem"
        data-l10n-id="firefoxview-bookmarks-separator"
        aria-selected=${this.isTabItemSelected(tabItem)}
        aria-level=${this.level}
        aria-posinset=${i + 1}
        aria-setsize=${this.tabItems.length}
        tabindex=${tabIndex}
        data-guid=${tabItem.guid}
        .guid=${tabItem.guid}
        @click=${e => this.#onItemSelect(e, tabItem.guid)}
        @keydown=${e => this.#onItemSelect(e, tabItem.guid)}
      ></div>`;
    }
    const title = this.#getBestTitleForItem(tabItem);
    if (tabItem.children !== undefined) {
      let folderKind = null;
      if (tabItem.isTagsRoot) {
        folderKind = "tags-root";
      } else if (tabItem.isTagContainer) {
        folderKind = "tag-container";
      } else if (tabItem.isPlaceContainer) {
        folderKind = "place-container";
      }
      if (!tabItem.children.length) {
        return html`<div
          class="bookmark-folder-label"
          style=${this.#folderStyle()}
          ?cutting=${this.cutGuids.has(tabItem.bookmarkGuid)}
          role="treeitem"
          aria-label=${title}
          aria-selected=${this.isTabItemSelected(tabItem)}
          aria-level=${this.level}
          aria-posinset=${i + 1}
          aria-setsize=${this.tabItems.length}
          data-folder-kind=${ifDefined(folderKind)}
          tabindex=${tabIndex}
          draggable="true"
          data-guid=${tabItem.guid}
          @click=${e => this.#onItemSelect(e, tabItem.guid)}
          @keydown=${e => this.#onItemSelect(e, tabItem.guid)}
          @auxclick=${e => this.#onFolderAuxClick(e, tabItem.guid)}
          @mouseenter=${e => this.#updateFolderTooltip(e, title)}
          .guid=${tabItem.guid}
        >
          ${this.#folderCellsTemplate(tabItem, title)}
        </div>`;
      }
      return html`
        <details
          ?open=${this.expandedFolderGuids.has(tabItem.guid)}
          @toggle=${e => this.#onFolderToggle(e, tabItem.guid)}
          data-folder-kind=${ifDefined(folderKind)}
          .guid=${tabItem.guid}
        >
          <summary
            style=${this.#folderStyle()}
            draggable="true"
            part="summary"
            ?cutting=${this.cutGuids.has(tabItem.bookmarkGuid)}
            role="treeitem"
            aria-label=${title}
            aria-selected=${this.isTabItemSelected(tabItem)}
            aria-level=${this.level}
            aria-posinset=${i + 1}
            aria-setsize=${this.tabItems.length}
            tabindex=${tabIndex}
            data-guid=${tabItem.guid}
            @click=${e => this.#onItemSelect(e, tabItem.guid)}
            @keydown=${e => this.#onItemSelect(e, tabItem.guid)}
            @auxclick=${e => this.#onFolderAuxClick(e, tabItem.guid)}
            @mouseenter=${e => this.#updateFolderTooltip(e, title)}
          >
            ${this.#folderCellsTemplate(tabItem, title)}
          </summary>
          <div id="content">
            <bookmark-list
              .level=${this.level + 1}
              maxTabsLength="-1"
              secondaryActionClass="delete-button"
              .tabItems=${tabItem.children}
              .expandedFolderGuids=${this.expandedFolderGuids}
              .cutGuids=${this.cutGuids}
              .folderGuid=${this.#getFolderGuid(tabItem)}
              .tagName=${tabItem.queryTag}
              .readOnly=${!this.#getFolderGuid(tabItem) && !tabItem.queryTag}
              .managementColumns=${this.managementColumns}
              .viewSorted=${this.viewSorted}
              @fxview-tab-list-primary-action=${this.onPrimaryAction}
              @fxview-tab-list-secondary-action=${this.onSecondaryAction}
            >
            </bookmark-list>
          </div>
        </details>
      `;
    }
    return html`
      <bookmark-row
        ?active=${i == this.activeIndex}
        ?cutting=${this.cutGuids.has(tabItem.bookmarkGuid)}
        draggable="true"
        .managementColumns=${this.managementColumns}
        .managementItem=${tabItem}
        .managementLevel=${this.level}
        .canClose=${ifDefined(tabItem.canClose)}
        .closedId=${ifDefined(tabItem.closedId)}
        compact
        .currentActiveElementId=${this.currentActiveElementId}
        .closeRequested=${tabItem.closeRequested}
        .favicon=${tabItem.icon}
        .guid=${ifDefined(tabItem.guid)}
        .hasPopup=${this.hasPopup}
        .indicators=${tabItem.indicators}
        role="treeitem"
        aria-label=${title}
        aria-level=${this.level}
        aria-posinset=${i + 1}
        aria-setsize=${this.tabItems.length}
        .searchQuery=${ifDefined(this.searchQuery)}
        .secondaryActionClass=${ifDefined(
          this.secondaryActionClass ?? tabItem.secondaryActionClass
        )}
        .secondaryL10nArgs=${ifDefined(tabItem.secondaryL10nArgs)}
        .secondaryL10nId=${tabItem.secondaryL10nId}
        .selected=${this.isTabItemSelected(tabItem)}
        .tabElement=${ifDefined(tabItem.tabElement)}
        tabindex=${tabIndex}
        .title=${title}
        .url=${tabItem.url}
        @keydown=${e => {
          if (!e.defaultPrevented) {
            e.currentTarget.primaryActionHandler(e);
          }
        }}
      ></bookmark-row>
    `;
  };

  #folderStyle() {
    return styleMap(
      this.managementColumns?.length
        ? {
            gridTemplateColumns: managementColumnWidths(this.managementColumns),
            "--management-indent": `${Math.max(0, this.level - 1) * 24}px`,
          }
        : {}
    );
  }

  #folderCellsTemplate(item, title) {
    const titleContent = html`<span
      class="bookmark-folder-title text-truncated-ellipsis"
      dir="auto"
      >${title}</span
    >`;
    return this.managementColumns?.length
      ? this.managementColumns.map(column =>
          managementCellTemplate(column, item, titleContent)
        )
      : titleContent;
  }

  /**
   * Gets a display title for a bookmark item.
   *
   * @param {BookmarkItem} tabItem
   * @returns {string}
   */
  #getBestTitleForItem(tabItem) {
    return (
      tabItem.title ||
      lazy.PlacesUIUtils.getBestTitleForUri(tabItem.uri, true) ||
      lazy.PlacesUIUtils.promptLocalization.formatValueSync("places-no-title")
    );
  }

  stylesheets() {
    return [
      super.stylesheets(),
      html`<link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/bookmark-list.css"
      />`,
    ];
  }

  render() {
    if (this.searchQuery && !this.tabItems.length) {
      return this.emptySearchResultsTemplate();
    }
    return html`
      ${this.stylesheets()}
      <div
        id="fxview-tab-list"
        class="fxview-tab-list"
        role=${this.level > 1 ? "group" : "tree"}
        @keydown=${this.handleFocusElementInRow}
        @dragstart=${this.#onDragStart}
        @dragover=${this.#onDragOver}
        @dragleave=${this.#onDragLeave}
        @drop=${this.#onDrop}
        @dragend=${this.#onDragEnd}
      >
        <div class="drag-indicator"></div>
        <virtual-list
          .activeIndex=${this.activeIndex}
          .items=${this.tabItems}
          .template=${this.itemTemplate}
          .getItemHeight=${this.getItemHeight}
        ></virtual-list>
      </div>
      <slot name="menu"></slot>
    `;
  }

  #onFolderToggle(e, guid) {
    this.dispatchEvent(
      new CustomEvent("folder-toggle", {
        bubbles: true,
        composed: true,
        detail: { guid, open: e.target.open },
      })
    );
  }

  #onItemSelect(event, guid) {
    if (event.type !== "click" && event.code !== "Space") {
      return;
    }
    if (event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      this.dispatchEvent(
        new CustomEvent("shift-select", {
          bubbles: true,
          composed: true,
          detail: { row: { guid } },
        })
      );
      return;
    }
    if (event.getModifierState("Accel")) {
      event.preventDefault();
      event.stopPropagation();
      this.treeView.toggleSelection(this, guid);
    } else {
      this.treeView.resetSelection();
    }
    this.dispatchEvent(
      new CustomEvent("set-anchor", {
        bubbles: true,
        composed: true,
        detail: { guid },
      })
    );
  }

  #onFolderAuxClick(e, guid) {
    if (e.button !== 1) {
      return;
    }
    e.preventDefault();
    const folder = this.tabItems.find(item => item.guid === guid);
    this.dispatchEvent(
      new CustomEvent("bookmark-folder-middleclick", {
        bubbles: true,
        composed: true,
        detail: { ...folder, isFolder: true },
      })
    );
  }

  #updateFolderTooltip(e, title) {
    let el = e.currentTarget;
    if (el.scrollWidth > el.clientWidth) {
      el.title = title;
    } else {
      el.removeAttribute("title");
    }
  }

  #findBookmarkElement(composedPath) {
    for (const element of composedPath) {
      if (!element?.guid) {
        continue;
      }
      const item = this.tabItems.find(
        bookmark => bookmark.guid === element.guid
      );
      if (item) {
        return item;
      }
    }
    return null;
  }

  #getFolderGuid(item) {
    return (
      item.targetFolderGuid ||
      (item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER &&
        !item.isPlaceContainer &&
        item.bookmarkGuid)
    );
  }

  #dropTargetForElement(element, guid, orientation) {
    const item = this.tabItems.find(bookmark => bookmark.guid === guid);
    return item
      ? {
          ...item,
          element,
          orientation,
          isFolder: Array.isArray(item.children),
          folderGuid: this.#getFolderGuid(item),
        }
      : null;
  }

  #findDropTarget(composedPath, clientY) {
    if (this.tagName) {
      return this.#getFolderDropTarget();
    }
    for (const element of composedPath) {
      if (!element || element.nodeType !== Node.ELEMENT_NODE) {
        continue;
      }
      if (
        element.localName === "summary" ||
        element.classList.contains("bookmark-folder-label")
      ) {
        const guid =
          element.localName === "summary"
            ? element.parentElement.guid
            : element.guid;
        const rect = element.getBoundingClientRect();
        const position = (clientY - rect.top) / rect.height;
        let orientation = DROP_ON;
        if (position < 0.25) {
          orientation = DROP_BEFORE;
        } else if (position > 0.75) {
          orientation = DROP_AFTER;
        }
        return this.#dropTargetForElement(element, guid, orientation);
      }
      if (
        (element.localName === "bookmark-row" ||
          element.classList.contains("bookmark-separator")) &&
        element.guid
      ) {
        const rect = element.getBoundingClientRect();
        return this.#dropTargetForElement(
          element,
          element.guid,
          clientY < rect.top + rect.height / 2 ? DROP_BEFORE : DROP_AFTER
        );
      }
      if (element.id === "fxview-tab-list") {
        break;
      }
    }
    return null;
  }

  #getSupportedFlavor(dataTransfer) {
    const types = [...dataTransfer.types];
    for (const flavor of lazy.PlacesUIUtils.SUPPORTED_FLAVORS) {
      if (types.includes(flavor)) {
        return flavor;
      }
    }
    return null;
  }

  #showDropIndicator(target) {
    if (activeDropList && activeDropList !== this) {
      const previousList = activeDropList;
      previousList.#cleanupIndicator();
      previousList.#dropTarget = null;
    }
    activeDropList = this;
    const listEl = this.shadowRoot?.querySelector("#fxview-tab-list");
    if (!listEl) {
      return;
    }
    const indicator = listEl.querySelector(".drag-indicator");
    if (!indicator) {
      return;
    }
    if (target.orientation === DROP_ON) {
      target.element.setAttribute("drag-over", "");
      indicator.classList.remove("visible");
      return;
    }
    const listRect = listEl.getBoundingClientRect();
    const itemRect = target.element.getBoundingClientRect();
    const indicatorTop =
      itemRect.top -
      listRect.top +
      (target.orientation === DROP_AFTER ? itemRect.height : 0);
    indicator.style.top = `${indicatorTop}px`;
    indicator.classList.add("visible");
  }

  #cleanupIndicator() {
    if (this.#dropTarget?.orientation === DROP_ON) {
      this.#dropTarget.element.removeAttribute("drag-over");
    }
    const listEl = this.shadowRoot?.querySelector("#fxview-tab-list");
    listEl?.querySelector(".drag-indicator")?.classList.remove("visible");
    if (activeDropList === this) {
      activeDropList = null;
    }
    this.#clearHoverFolderExpand();
  }

  // Arms a timer that expands a collapsed folder when the user dwells over it
  // during a drag, so they can drop into nested folders without first opening
  // them by hand. Only non-empty folders (rendered as <details>) participate.
  #scheduleHoverFolderExpand(target) {
    const shouldArm =
      target?.isFolder &&
      target.orientation === DROP_ON &&
      target.element.localName === "details" &&
      !target.element.open;
    if (!shouldArm) {
      this.#clearHoverFolderExpand();
      return;
    }
    if (this.#hoverFolderGuid === target.guid) {
      return;
    }
    this.#clearHoverFolderExpand();
    this.#hoverFolderGuid = target.guid;
    const detailsEl = target.element;
    this.#hoverFolderTimer = setTimeout(() => {
      this.#hoverFolderTimer = null;
      this.#hoverFolderGuid = null;
      if (detailsEl.isConnected && !detailsEl.open) {
        detailsEl.open = true;
      }
    }, DRAG_HOVER_EXPAND_DELAY_MS);
  }

  #clearHoverFolderExpand() {
    if (this.#hoverFolderTimer) {
      clearTimeout(this.#hoverFolderTimer);
      this.#hoverFolderTimer = null;
    }
    this.#hoverFolderGuid = null;
  }

  #onDragStart(e) {
    const item = this.#findBookmarkElement(e.composedPath());
    if (!item) {
      e.preventDefault();
      return;
    }
    this.#draggedGuid = item.guid;
    const tree = this.treeView.host;
    const items = tree.getTransferItems(
      this.treeView.isSelected(this, item.guid)
        ? this.treeView.getSelectedTabItems()
        : [item]
    );
    if (!items.length) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.clearData();
    for (const [type, data] of tree.getTransferData(items)) {
      e.dataTransfer.setData(type, data);
    }
    e.dataTransfer.effectAllowed = items.every(
      bookmark =>
        bookmark.bookmarkGuid &&
        !bookmark.tagName &&
        !lazy.PlacesUtils.isRootItem(bookmark.guid)
    )
      ? "copyMove"
      : "copy";
    e.stopPropagation();
  }

  #onDragOver(e) {
    e.stopPropagation();
    const flavor = this.#getSupportedFlavor(e.dataTransfer);
    if (!flavor) {
      return;
    }
    let target = this.#findDropTarget(e.composedPath(), e.clientY);
    if (!target) {
      target = this.#getFolderDropTarget();
    }
    const tagNodes = target?.queryTag
      ? this.#getTransferNodes(e.dataTransfer, flavor)
      : null;
    if (
      !target ||
      !this.#canInsertAt(target) ||
      target.guid === this.#draggedGuid ||
      this.#isFixedSortFolderTarget(target) ||
      (tagNodes && (!tagNodes.length || tagNodes.some(item => !item.uri)))
    ) {
      this.#cleanupIndicator();
      this.#dropTarget = null;
      return;
    }
    e.preventDefault();
    if (
      this.#dropTarget?.orientation === DROP_ON &&
      (this.#dropTarget.element !== target.element ||
        target.orientation !== DROP_ON)
    ) {
      this.#dropTarget.element.removeAttribute("drag-over");
    }
    this.#showDropIndicator(target);
    this.#dropTarget = target;
    this.#scheduleHoverFolderExpand(target);
    e.dataTransfer.dropEffect =
      target.queryTag ||
      !lazy.PlacesUIUtils.PLACES_FLAVORS.includes(flavor) ||
      e.dataTransfer.effectAllowed === "copy" ||
      e.dataTransfer.dropEffect === "copy" ||
      e.ctrlKey
        ? "copy"
        : "move";
  }

  #getFolderDropTarget() {
    const parentDetails = this.closest("details");
    if (parentDetails?.guid) {
      return {
        element: parentDetails,
        guid: parentDetails.guid,
        orientation: DROP_ON,
        isFolder: true,
        folderGuid: this.folderGuid,
        queryTag: this.tagName,
      };
    }
    return null;
  }

  #canInsertAt(target) {
    if (this.viewSorted && target.orientation !== DROP_ON) {
      return false;
    }
    return (
      !this.readOnly ||
      (target.orientation === DROP_ON &&
        !!(target.folderGuid || target.queryTag))
    );
  }

  #isFixedSortFolderTarget(target) {
    return (
      target.isFolder &&
      target.orientation === DROP_ON &&
      !target.folderGuid &&
      !target.queryTag
    );
  }

  #onDragLeave(e) {
    let node = e.relatedTarget;
    while (node) {
      const root = node.getRootNode?.();
      if (ShadowRoot.isInstance(root)) {
        node = root.host;
      } else {
        node = node.parentNode;
      }
      if (node === this) {
        return;
      }
    }
    this.#cleanupIndicator();
    this.#dropTarget = null;
  }

  #onDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const target = this.#dropTarget;
    this.#cleanupIndicator();
    this.#dropTarget = null;
    if (!target || !this.#canInsertAt(target)) {
      return;
    }
    const flavor = this.#getSupportedFlavor(e.dataTransfer);
    if (!flavor) {
      return;
    }
    const validNodes = this.#getTransferNodes(e.dataTransfer, flavor);
    if (
      !validNodes.length ||
      (target.queryTag && validNodes.some(item => !item.uri))
    ) {
      return;
    }
    const doCopy =
      !lazy.PlacesUIUtils.PLACES_FLAVORS.includes(flavor) ||
      e.dataTransfer.dropEffect === "copy";
    this.#doInsert(validNodes, target, doCopy);
  }

  #getTransferNodes(dataTransfer, flavor) {
    if (flavor === TAB_DROP_TYPE) {
      return this.#getNodesFromTabDrop(dataTransfer);
    }
    try {
      const data = dataTransfer.getData(flavor);
      return data ? lazy.PlacesUtils.unwrapNodes(data, flavor).validNodes : [];
    } catch (ex) {
      return [];
    }
  }

  #getNodesFromTabDrop(dataTransfer) {
    const nodes = [];
    const dropCount = dataTransfer.mozItemCount || 1;
    for (let i = 0; i < dropCount; i++) {
      const data = dataTransfer.mozGetDataAt(TAB_DROP_TYPE, i);
      if (!data) {
        continue;
      }
      if (
        XULElement.isInstance(data) &&
        data.localName === "tab" &&
        data.documentGlobal.isChromeWindow
      ) {
        const uri = data.linkedBrowser.currentURI;
        nodes.push({
          uri: uri?.spec ?? "about:blank",
          title: data.label,
          type: lazy.PlacesUtils.TYPE_X_MOZ_URL,
        });
      } else if (
        XULElement.isInstance(data) &&
        data.localName === "tab-split-view-wrapper" &&
        data.documentGlobal.isChromeWindow
      ) {
        for (const tab of data.tabs) {
          nodes.push({
            uri: tab.linkedBrowser.currentURI?.spec ?? "about:blank",
            title: tab.label,
            type: lazy.PlacesUtils.TYPE_X_MOZ_URL,
          });
        }
      }
    }
    return nodes;
  }

  async #doInsert(validNodes, target, doCopy) {
    let insertionPoint;
    if (target.queryTag) {
      insertionPoint = { isTag: true, tagName: target.queryTag };
    } else if (target.orientation === DROP_ON) {
      insertionPoint = {
        guid: target.folderGuid,
        isTag: false,
        getIndex: async () => lazy.PlacesUtils.bookmarks.DEFAULT_INDEX,
      };
    } else {
      let fetchInfo;
      try {
        fetchInfo = await lazy.PlacesUtils.bookmarks.fetch({
          guid: target.bookmarkGuid,
        });
      } catch (ex) {
        return;
      }
      if (!fetchInfo) {
        return;
      }
      insertionPoint = {
        guid: fetchInfo.parentGuid,
        isTag: false,
        getIndex: async () =>
          target.orientation === DROP_BEFORE
            ? fetchInfo.index
            : fetchInfo.index + 1,
      };
    }
    if (!insertionPoint.isTag) {
      const destination = await lazy.PlacesUtils.bookmarks.fetch(
        { guid: insertionPoint.guid },
        null,
        { includePath: true }
      );
      if (
        !destination ||
        destination.type !== lazy.PlacesUtils.bookmarks.TYPE_FOLDER ||
        validNodes.some(
          item =>
            item.itemGuid === destination.guid ||
            destination.path?.some(ancestor => ancestor.guid === item.itemGuid)
        )
      ) {
        return;
      }
    }
    await lazy.PlacesUIUtils.handleTransferItems(
      validNodes,
      insertionPoint,
      doCopy,
      null
    );
  }

  #onDragEnd() {
    this.#cleanupIndicator();
    this.#dropTarget = null;
    this.#draggedGuid = null;
  }
}
customElements.define("bookmark-list", BookmarkList);

export class BookmarkRow extends TreeRow {}
customElements.define("bookmark-row", BookmarkRow);
