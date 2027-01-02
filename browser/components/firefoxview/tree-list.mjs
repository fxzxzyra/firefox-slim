/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  classMap,
  html,
  ifDefined,
  styleMap,
  when,
} from "chrome://global/content/vendor/lit.all.mjs";

import {
  FxviewTabListBase,
  FxviewTabRowBase,
} from "chrome://browser/content/firefoxview/fxview-tab-list.mjs";

import {
  managementCellTemplate,
  managementColumnWidths,
} from "./management-columns.mjs";

export class TreeList extends FxviewTabListBase {
  constructor() {
    super();
    // Panel is open, assume we always want to react to updates.
    this.updatesPaused = false;
    this.multiSelect = true;
    this.inTree = false;
    this.level = 1;
  }

  static queries = {
    ...FxviewTabListBase.queries,
    rowEls: {
      all: "view-tree-row",
    },
  };

  static properties = {
    inTree: { type: Boolean },
    level: { type: Number },
    label: { type: String },
    showFullUrl: { type: Boolean },
    mediumView: { type: Boolean, reflect: true, attribute: "medium-view" },
    inactiveWindow: {
      type: Boolean,
      reflect: true,
      attribute: "inactive-window",
    },
    rowsDraggable: { type: Boolean },
    managementColumns: { type: Array },
  };

  /**
   * The tree view controller that owns selection state for the page this list
   * belongs to.
   *
   * @returns {TreeView}
   */
  get treeView() {
    let host = this.getRootNode()?.host;
    while (host) {
      if (host.treeView) {
        return host.treeView;
      }
      host = host.getRootNode()?.host;
    }
    return null;
  }

  #dispatchFocusRowEvent = event => {
    const item = event
      .composedPath()
      .find(node => node.guid || node.dataset?.guid);
    if (!item || item.getRootNode().host !== this) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent("focus-row", {
        bubbles: true,
        composed: true,
        detail: { guid: item.guid || item.dataset.guid },
      })
    );
  };

  #selectionController = null;

  connectedCallback() {
    super.connectedCallback();
    this.#selectionController = this.treeView;
    this.addEventListener("focusin", this.#dispatchFocusRowEvent);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("focusin", this.#dispatchFocusRowEvent);
    this.#selectionController?.clearSelectionForList(this);
    this.#selectionController = null;
  }

  willUpdate(changedProperties) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("tabItems") && Array.isArray(this.tabItems)) {
      for (const item of this.tabItems) {
        item.guid ??= Services.uuid.generateUUID().toString();
      }
    }
  }

  updated(changes) {
    super.updated(changes);
    if (changes.has("tabItems")) {
      this.#selectionController?.reconcileSelection(this);
    }
  }

  handleFocusElementInRow(e) {
    if (!this.treeView) {
      super.handleFocusElementInRow(e);
      return;
    }
    this.treeView.handleKeydown(e);
    if (e.defaultPrevented) {
      e.stopPropagation();
    }
  }

  toggleRowSelection(guid) {
    this.treeView?.toggleSelection(this, guid);
  }

  clearSelection() {
    this.treeView?.resetSelection();
  }

  selectAll() {
    this.treeView?.selectAllInList(this);
  }

  itemTemplate = (tabItem, i) => {
    const tabIndex = this.treeView?.isActiveNode(this, tabItem.guid) ? 0 : -1;
    let time;
    if (tabItem.time) {
      // Some APIs report the timestamp in microseconds (16 digits); the row
      // expects milliseconds.
      const stringTime = tabItem.time.toString();
      time = stringTime.length === 16 ? tabItem.time / 1000 : tabItem.time;
    }
    return html`
      <view-tree-row
        ?active=${i == this.activeIndex}
        .canClose=${ifDefined(tabItem.canClose)}
        .closedId=${ifDefined(tabItem.closedId)}
        compact
        .currentActiveElementId=${this.currentActiveElementId}
        .closeRequested=${tabItem.closeRequested}
        .containerObj=${tabItem.containerObj}
        .dateTimeFormat=${this.dateTimeFormat}
        draggable=${!!this.rowsDraggable}
        .guid=${tabItem.guid}
        .hasPopup=${this.hasPopup}
        .indicators=${tabItem.indicators}
        .managementColumns=${this.managementColumns}
        .managementItem=${tabItem}
        .managementLevel=${this.level}
        .mediumView=${this.mediumView}
        .showFullUrl=${this.showFullUrl}
        .inactiveWindow=${this.inactiveWindow}
        role=${this.inTree ? "treeitem" : "listitem"}
        aria-label=${ifDefined(
          this.managementColumns?.length
            ? tabItem.title || tabItem.url
            : undefined
        )}
        aria-level=${ifDefined(this.inTree ? this.level : undefined)}
        aria-posinset=${ifDefined(this.inTree ? i + 1 : undefined)}
        aria-setsize=${ifDefined(
          this.inTree ? this.tabItems.length : undefined
        )}
        .searchQuery=${ifDefined(this.searchQuery)}
        .secondaryActionClass=${ifDefined(
          this.secondaryActionClass ?? tabItem.secondaryActionClass
        )}
        .secondaryL10nArgs=${ifDefined(tabItem.secondaryL10nArgs)}
        .secondaryL10nId=${tabItem.secondaryL10nId}
        .selected=${this.isTabItemSelected(tabItem)}
        aria-selected=${this.inTree
          ? this.isTabItemSelected(tabItem)
          : ifDefined(undefined)}
        .sourceClosedId=${ifDefined(tabItem.sourceClosedId)}
        .sourceWindowId=${ifDefined(tabItem.sourceWindowId)}
        .tabElement=${ifDefined(tabItem.tabElement)}
        tabindex=${tabIndex}
        .time=${time}
        .visitCount=${tabItem.visitCount}
        .timeMsPref=${this.timeMsPref}
        .title=${tabItem.title}
        .url=${tabItem.url}
        @keydown=${e => {
          if (!e.defaultPrevented) {
            e.currentTarget.primaryActionHandler(e);
          }
        }}
      ></view-tree-row>
    `;
  };

  isTabItemSelected(tabItem) {
    return !!this.treeView?.isSelected(this, tabItem.guid);
  }

  stylesheets() {
    return [
      super.stylesheets(),
      html`<link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/tree-list.css"
      />`,
    ];
  }

  render() {
    if (!this.inTree || (this.searchQuery && !this.tabItems.length)) {
      return super.render();
    }
    return html`
      ${this.stylesheets()}
      <div
        id="fxview-tab-list"
        class="fxview-tab-list"
        role=${this.level > 1 ? "group" : "tree"}
        aria-label=${ifDefined(this.label)}
        aria-multiselectable=${this.level > 1
          ? ifDefined(undefined)
          : !!this.treeView?.multiSelect}
        @keydown=${this.handleFocusElementInRow}
      >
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
}
customElements.define("view-tree-list", TreeList);

const { FaviconUtils } = ChromeUtils.importESModule(
  "moz-src:///toolkit/modules/FaviconUtils.sys.mjs"
);
const { PlacesUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesUtils.sys.mjs"
);
const pageIcons = new Map();
const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");

async function loadPageIcon(url, entry) {
  const revision = ++entry.revision;
  let icon = null;
  try {
    const favicon = await PlacesUtils.favicons.getFaviconForPage(
      Services.io.newURI(url)
    );
    icon = favicon?.dataURI.spec ?? null;
  } catch {
    // Leave the default icon for invalid URLs or an unavailable cache.
  }
  if (revision !== entry.revision) {
    return;
  }
  entry.icon = icon;
  for (const row of entry.rows) {
    row.favicon = icon;
  }
}

function onFaviconChanges(events) {
  for (const url of new Set(events.map(event => event.url))) {
    const entry = pageIcons.get(url);
    if (entry) {
      loadPageIcon(url, entry);
    }
  }
}

function onColorSchemeChange() {
  for (const { icon, rows } of pageIcons.values()) {
    if (FaviconUtils.isSVGDataURI(icon)) {
      for (const row of rows) {
        row.requestUpdate();
      }
    }
  }
}

/**
 * A Firefox View tree row.
 *
 * Three Boolean states coexist on this row and they each mean something
 * different:
 *   - `active`   (inherited from FxviewTabRowBase): the row currently has
 *                keyboard focus via the parent list's activeIndex.
 *   - `selected`: the row is selected through the TreeView (user
 *                click or multi-select inside the panel).
 *   - `current`:  the row's tabElement is gBrowser.selectedTab. Tracked
 *                live via a MutationObserver on the tab's [selected]
 *                attribute.
 */
export class TreeRow extends FxviewTabRowBase {
  static properties = {
    containerObj: { type: Object },
    guid: { type: String, reflect: true, attribute: "data-guid" },
    selected: { type: Boolean, reflect: true },
    current: { type: Boolean, reflect: true },
    indicators: { type: Array },
    showFullUrl: { type: Boolean, reflect: true, attribute: "show-full-url" },
    visitCount: { type: Number },
    managementColumns: { type: Array },
    managementItem: { type: Object },
    managementLevel: { type: Number },
    mediumView: { type: Boolean, reflect: true, attribute: "medium-view" },
    inactiveWindow: {
      type: Boolean,
      reflect: true,
      attribute: "inactive-window",
    },
  };

  static queries = {
    ...FxviewTabRowBase.queries,
    urlEl: "#view-tree-row-url",
    timeEl: "#fxview-tab-row-time",
  };

  #tabSelectObserver = null;
  #pageURL = null;

  connectedCallback() {
    super.connectedCallback();
    this.#observeIcon();
  }

  #observeIcon() {
    if (!this.isConnected || this.#pageURL === this.url) {
      return;
    }
    this.#unobserveIcon();
    this.favicon = null;
    if (!this.url) {
      return;
    }
    if (!pageIcons.size) {
      PlacesUtils.observers.addListener(["favicon-changed"], onFaviconChanges);
      colorScheme.addEventListener("change", onColorSchemeChange);
    }
    this.#pageURL = this.url;
    let entry = pageIcons.get(this.url);
    if (!entry) {
      entry = { rows: new Set(), icon: null, revision: 0 };
      pageIcons.set(this.url, entry);
      loadPageIcon(this.url, entry);
    }
    entry.rows.add(this);
    this.favicon = entry.icon;
  }

  #unobserveIcon() {
    if (!this.#pageURL) {
      return;
    }
    const { rows } = pageIcons.get(this.#pageURL);
    rows.delete(this);
    if (!rows.size) {
      pageIcons.delete(this.#pageURL);
    }
    this.#pageURL = null;
    if (!pageIcons.size) {
      PlacesUtils.observers.removeListener(
        ["favicon-changed"],
        onFaviconChanges
      );
      colorScheme.removeEventListener("change", onColorSchemeChange);
    }
  }

  willUpdate(changedProperties) {
    super.willUpdate?.(changedProperties);
    if (changedProperties.has("url")) {
      this.#observeIcon();
    }
    if (changedProperties.has("tabElement")) {
      this.#tabSelectObserver?.disconnect();
      this.#tabSelectObserver = null;
      if (this.tabElement) {
        this.current = this.tabElement.selected;
        this.#tabSelectObserver = new MutationObserver(() => {
          this.current = this.tabElement?.selected ?? false;
        });
        this.#tabSelectObserver.observe(this.tabElement, {
          attributes: true,
          attributeFilter: ["selected"],
        });
      } else {
        this.current = false;
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#unobserveIcon();
    this.#tabSelectObserver?.disconnect();
    this.#tabSelectObserver = null;
  }

  get tooltipText() {
    if (!this.url) {
      return null;
    }
    if (!this.title || this.title == this.url) {
      return this.url;
    }
    return `${this.title}\n${this.url}`;
  }

  /**
   * Focus the entire row instead of delegating to its link or hover buttons.
   */
  focus(options) {
    HTMLElement.prototype.focus.call(this, options);
  }

  #getContainerClasses() {
    let containerClasses = ["fxview-tab-row-container-indicator", "icon"];
    if (this.containerObj) {
      let { icon, color } = this.containerObj;
      containerClasses.push(`identity-icon-${icon}`);
      containerClasses.push(`identity-color-${color}`);
    }
    return containerClasses;
  }

  #containerIndicatorTemplate() {
    let tabList = this.getRootNode().host;
    let tabsToCheck = tabList.tabItems;
    return html`${when(
      tabsToCheck.some(tab => tab.containerObj),
      () => html`<span class=${this.#getContainerClasses().join(" ")}></span>`
    )}`;
  }

  #getURLLabel() {
    if (this.showFullUrl) {
      return this.formatURIForDisplay(this.url);
    }
    if (!this.url) {
      return "";
    }
    try {
      return Services.eTLD.getBaseDomain(Services.io.newURI(this.url));
    } catch (e) {
      // No base domain (about:, file:, IP hosts, etc.); show a friendly label
      // the way Firefox View does.
      return this.formatURIForDisplay(this.url);
    }
  }

  #urlLabelTemplate() {
    return html`<span
      class="view-tree-row-url text-truncated-ellipsis"
      id="view-tree-row-url"
    >
      ${this.#getURLLabel()}
    </span>`;
  }

  secondaryButtonTemplate() {
    return html`${when(
      this.secondaryL10nId && this.secondaryActionClass,
      () =>
        html`<moz-button
          aria-haspopup=${ifDefined(this.hasPopup)}
          class=${classMap({
            "fxview-tab-row-button": true,
            [this.secondaryActionClass]: this.secondaryActionClass,
          })}
          data-l10n-args=${ifDefined(this.secondaryL10nArgs)}
          data-l10n-id=${this.secondaryL10nId}
          id="fxview-tab-row-secondary-button"
          type="icon ghost"
          @click=${this.secondaryActionHandler}
          iconSrc=${this.getIconSrc(this.secondaryActionClass)}
        ></moz-button>`
    )}`;
  }

  render() {
    return html`
      ${this.stylesheets()}
      ${when(
        this.containerObj,
        () => html`
          <link
            rel="stylesheet"
            href="chrome://browser/content/usercontext/usercontext.css"
          />
        `
      )}
      <link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/tree-row.css"
      />
      <a
        class=${classMap({
          "fxview-tab-row-main": true,
          "management-row": !!this.managementColumns?.length,
          "no-action-button-row": this.canClose === false,
          muted: this.indicators?.includes("muted"),
          attention: this.indicators?.includes("attention"),
          soundplaying: this.indicators?.includes("soundplaying"),
          "activemedia-blocked": this.indicators?.includes(
            "activemedia-blocked"
          ),
        })}
        style=${styleMap(
          this.managementColumns?.length
            ? {
                gridTemplateColumns: managementColumnWidths(
                  this.managementColumns
                ),
                "--management-indent": `${Math.max(0, (this.managementLevel || 1) - 1) * 24}px`,
              }
            : {}
        )}
        ?disabled=${this.closeRequested}
        href=${ifDefined(this.url)}
        id="fxview-tab-row-main"
        tabindex="-1"
        title=${this.tooltipText}
        @click=${this.primaryActionHandler}
        @auxclick=${this.auxActionHandler}
        @keydown=${this.primaryActionHandler}
      >
        ${this.managementColumns?.length
          ? this.managementColumns.map(column =>
              managementCellTemplate(
                column,
                this.managementItem,
                html`${this.faviconTemplate()} ${this.titleTemplate()}`
              )
            )
          : html` ${this.faviconTemplate()} ${this.titleTemplate()}
            ${when(
              this.mediumView,
              () =>
                html`${this.#urlLabelTemplate()}
                ${this.showFullUrl
                  ? html`<span class="view-tree-row-date-time"
                      >${this.dateTemplate()} ${this.timeTemplate()}
                      ${when(
                        Number.isFinite(this.visitCount),
                        () =>
                          html`<span
                            class="view-tree-row-visit-count"
                            data-l10n-id="firefoxview-history-visit-count"
                            data-l10n-args=${JSON.stringify({
                              count: this.visitCount,
                            })}
                          ></span>`
                      )}</span
                    >`
                  : this.timeTemplate()}`
            )}`}
      </a>
      ${this.#containerIndicatorTemplate()} ${this.secondaryButtonTemplate()}
    `;
  }
}
customElements.define("view-tree-row", TreeRow);
