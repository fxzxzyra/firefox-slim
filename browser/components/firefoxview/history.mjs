/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  html,
  ifDefined,
  styleMap,
  when,
} from "chrome://global/content/vendor/lit.all.mjs";
import { escapeHtmlEntities } from "./helpers.mjs";
import { ViewPage } from "./viewpage.mjs";
import { HISTORY_COLUMNS, ManagementColumns } from "./management-columns.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://browser/content/migration/migration-wizard.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://global/content/elements/moz-button.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://global/content/elements/moz-label.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://browser/content/firefoxview/tree-list.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserUtils: "resource://gre/modules/BrowserUtils.sys.mjs",
  HistoryController: "resource:///modules/HistoryController.sys.mjs",
  TreeView: "moz-src:///browser/components/firefoxview/TreeView.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PlacesUIUtils: "moz-src:///browser/components/places/PlacesUIUtils.sys.mjs",
  OpenInTabsUtils:
    "moz-src:///browser/components/tabbrowser/OpenInTabsUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

const historyLocalization = new Localization(["browser/firefoxView.ftl"], true);

const NEVER_REMEMBER_HISTORY_PREF = "browser.privatebrowsing.autostart";

class HistoryInView extends ViewPage {
  constructor() {
    super();
    this.columns = new ManagementColumns(this, {
      id: "history",
      definitions: HISTORY_COLUMNS,
      sortKeys: [
        "date",
        "site",
        "title",
        "url",
        "tags",
        "lastvisited",
        "mostvisited",
      ],
      onSort: (key, descending, userInitiated) =>
        this.#setSort(key, descending, userInitiated),
    });
    if (this.columns.sort) {
      this.controller.sortOption = this.columns.sort.key;
      this.controller.sortDescending = this.columns.sort.descending;
    }
    this._started = false;
    // Setting maxTabsLength to -1 for no max
    this.maxTabsLength = -1;
    this.fullyUpdated = false;
    this.cumulativeSearches = 0;
  }

  controller = new lazy.HistoryController(this);
  treeView = new lazy.TreeView(this, { selectAllInView: true });

  start() {
    if (this._started) {
      return;
    }
    this._started = true;

    this.controller.updateCache();

    this.toggleVisibilityInCardContainer();
  }

  stop() {
    if (!this._started) {
      return;
    }
    this._started = false;
    this.clearGroupContext();
    this.panelList?.hide(undefined, { force: true });

    this.toggleVisibilityInCardContainer();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop();
    this.migrationWizardDialog?.removeEventListener(
      "MigrationWizard:Close",
      this.migrationWizardDialog
    );
  }

  viewVisibleCallback() {
    this.start();
  }

  viewHiddenCallback() {
    this.stop();
  }

  static queries = {
    cards: { all: "card-container:not([hidden])" },
    migrationWizardDialog: "#migrationWizardDialog",
    emptyState: "fxview-empty-state",
    lists: { all: "view-tree-list" },
    searchTextbox: "moz-input-search",
    sortInputs: { all: "input[name=history-sort-option]" },
    panelList: "panel-list",
  };

  async getUpdateComplete() {
    await super.getUpdateComplete();
    await Promise.all(Array.from(this.cards).map(card => card.updateComplete));
  }

  onPrimaryAction(e) {
    this.clearGroupContext();
    const row = e.originalTarget;
    const list = row.getRootNode().host;
    const { originalEvent } = e.detail;
    row.focus();
    if (
      originalEvent.shiftKey &&
      (originalEvent.type === "click" || originalEvent.code === "Space")
    ) {
      list.dispatchEvent(
        new CustomEvent("shift-select", {
          bubbles: true,
          composed: true,
          detail: { row },
        })
      );
      return;
    }
    if (
      (originalEvent.type === "click" &&
        originalEvent.getModifierState("Accel")) ||
      (originalEvent.type === "keydown" && originalEvent.code === "Space")
    ) {
      list.toggleRowSelection(row.guid);
      list.dispatchEvent(
        new CustomEvent("set-anchor", {
          bubbles: true,
          composed: true,
          detail: { guid: row.guid },
        })
      );
      return;
    }
    this.treeView.resetSelection();
    const win = e.target.documentGlobal.browsingContext.topChromeWindow;
    if (win.openTrustedLinkIn) {
      const where = originalEvent.ctrlKey
        ? "tab"
        : lazy.BrowserUtils.whereToOpenLink(originalEvent, false, true);
      win.openTrustedLinkIn(row.url, where == "current" ? "tab" : where, {
        inBackground: originalEvent.ctrlKey,
      });
    }
    // Record telemetry
    Glean.firefoxviewNext.historyVisits.record();

    if (this.controller.searchQuery) {
      Glean.firefoxview.cumulativeSearches.history.accumulateSingleSample(
        this.cumulativeSearches
      );
      this.cumulativeSearches = 0;
    }
  }

  get #forgetSiteTarget() {
    if (this.contextGroup) {
      return null;
    }
    const pages = this.selectedHistory;
    if (pages.length !== 1) {
      return null;
    }
    let host;
    try {
      host = Services.io.newURI(pages[0].url).host;
    } catch (ex) {
      return null;
    }
    if (!host) {
      return null;
    }
    let hostOrBaseDomain = host;
    try {
      hostOrBaseDomain = Services.eTLD.getBaseDomainFromHost(host);
    } catch (ex) {}
    return { host, hostOrBaseDomain };
  }

  async forgetAboutThisSite(e) {
    const target = this.#forgetSiteTarget;
    if (!target) {
      return;
    }
    await this.getWindow().gDialogBox.open(
      "chrome://browser/content/places/clearDataForSite.xhtml",
      target
    );
    this.recordContextMenuTelemetry("forget-about-this-site", e, "history");
  }

  get selectedHistory() {
    if (!this.treeView.selectedRows.size) {
      return [];
    }
    return [
      ...new Map(
        this.getNodesInOrder()
          .filter(node => this.treeView.isSelected(node.list, node.item.guid))
          .map(node => [node.item.url, node.item])
      ).values(),
    ];
  }

  getNodesInOrder() {
    const nodes = [];
    for (const list of this.lists) {
      const card = list.closest("card-container");
      if (card?.isExpanded === false || card?.hidden) {
        continue;
      }
      for (const [index, item] of list.tabItems.entries()) {
        nodes.push({
          type: "row",
          list,
          item,
          index,
          get domNode() {
            return list.shadowRoot.querySelector(
              `[data-guid="${CSS.escape(item.guid)}"]`
            );
          },
        });
      }
    }
    return nodes;
  }

  setExpanded() {
    return false;
  }

  onCardToggle(event) {
    if (!event.target.isExpanded) {
      for (const list of event.target.querySelectorAll("view-tree-list")) {
        this.treeView.clearSelectionForList(list);
      }
    }
    this.requestUpdate();
  }

  selectContextRow(row) {
    this.clearGroupContext();
    const list = row.getRootNode().host;
    this.triggerNode = row;
    if (!this.treeView.isSelected(list, row.guid)) {
      this.treeView.resetSelection();
      this.treeView.selectRowInList(list, row.guid);
    }
  }

  onHistoryMenuHidden() {
    if (!this.panelList.open) {
      this.clearGroupContext();
    }
  }

  clearGroupContext() {
    if (this.contextGroup) {
      this.contextGroup = null;
      this.requestUpdate();
    }
  }

  get contextPages() {
    return this.contextGroup
      ? [
          ...new Map(
            this.contextGroup.items.map(item => [item.url, item])
          ).values(),
        ]
      : this.selectedHistory;
  }

  openGroupMenu(event, group) {
    event.preventDefault();
    event.stopPropagation();
    this.contextGroup = group;
    this.triggerNode = null;
    this.requestUpdate();
    this.panelList.show(event, event.currentTarget);
  }

  #groupLabel(group) {
    return (
      group.domain ||
      historyLocalization.formatValueSync(group.l10nId, {
        date: group.items[0].time,
      })
    );
  }

  groupMenuTemplate(group) {
    return html`<moz-button
      slot="secondary-header"
      type="icon ghost"
      iconsrc="chrome://global/skin/icons/more.svg"
      data-l10n-id="firefoxview-history-group-actions"
      data-l10n-args=${JSON.stringify({ group: this.#groupLabel(group) })}
      aria-haspopup="menu"
      aria-expanded=${String(this.contextGroup === group)}
      @click=${event => this.openGroupMenu(event, group)}
      @contextmenu=${event => this.openGroupMenu(event, group)}
    ></moz-button>`;
  }

  onSecondaryAction(e) {
    this.selectContextRow(e.originalTarget);
    this.panelList.toggle(e.detail.originalEvent);
  }

  onContextMenu(event) {
    const row = event
      .composedPath()
      .find(node => node.localName === "view-tree-row");
    if (!row) {
      return;
    }
    event.preventDefault();
    this.selectContextRow(row);
    this.panelList.show(event, row);
  }

  onHistoryKeydown(event) {
    if (event.defaultPrevented || event.altKey || event.shiftKey) {
      return;
    }
    const row = event
      .composedPath()
      .find(node => node.localName === "view-tree-row");
    if (!row) {
      return;
    }
    if (!event.getModifierState("Accel") && event.key === "Delete") {
      event.preventDefault();
      this.selectContextRow(row);
      this.deleteFromHistory();
    } else if (
      event.getModifierState("Accel") &&
      event.key.toLowerCase() === "c"
    ) {
      event.preventDefault();
      this.selectContextRow(row);
      this.copyLink();
    }
  }

  async deleteFromHistory(event) {
    if (event) {
      this.recordContextMenuTelemetry("delete-from-history", event);
    }
    try {
      if (this.contextGroup) {
        await this.controller.deleteHistoryGroup(this.contextGroup);
      } else {
        await this.controller.deleteFromHistory(this.selectedHistory);
      }
    } catch (error) {
      console.error(error);
    }
  }

  copyLink(event) {
    const pages = this.contextPages;
    if (!pages.length) {
      return;
    }
    const transferable = Cc[
      "@mozilla.org/widget/transferable;1"
    ].createInstance(Ci.nsITransferable);
    transferable.init(null);
    for (const type of [
      lazy.PlacesUtils.TYPE_X_MOZ_URL,
      lazy.PlacesUtils.TYPE_HTML,
      lazy.PlacesUtils.TYPE_PLAINTEXT,
    ]) {
      const text = pages
        .map(page =>
          lazy.PlacesUtils.wrapNode(
            {
              type: Ci.nsINavHistoryResultNode.RESULT_TYPE_URI,
              uri: page.url,
              title: page.title,
            },
            type
          )
        )
        .join(lazy.PlacesUtils.endl);
      transferable.addDataFlavor(type);
      transferable.setTransferData(
        type,
        lazy.PlacesUtils.toISupportsString(text)
      );
    }
    Services.clipboard.setData(
      transferable,
      null,
      Ci.nsIClipboard.kGlobalClipboard
    );
    if (event) {
      this.recordContextMenuTelemetry("copy-link", event);
    }
  }

  async openSelectedInTabs(event) {
    const pages = this.contextPages;
    if (
      pages.length &&
      (await lazy.OpenInTabsUtils.promiseConfirmOpenInTabs(
        pages.length,
        this.getWindow()
      ))
    ) {
      lazy.PlacesUIUtils.openTabset(
        pages.map(page => ({ uri: page.url, isBookmark: false })),
        event,
        this.getWindow()
      );
    }
  }

  bookmarkSelected() {
    return lazy.PlacesUIUtils.showBookmarkPagesDialog(
      this.contextPages.map(page => ({
        uri: Services.io.newURI(page.url),
        title: page.title,
      })),
      [],
      this.getWindow()
    );
  }

  onChangeSortOption(e) {
    this.clearGroupContext();
    this.panelList?.hide(undefined, { force: true });
    this.treeView.resetSelection();
    this.controller.onChangeSortOption(e);
    this.columns.saveSort(
      this.controller.sortOption,
      this.controller.sortDescending
    );
    Glean.firefoxviewNext.sortHistoryTabs.record({
      sort_type: this.controller.sortOption,
      search_start: this.controller.searchQuery ? "true" : "false",
    });
  }

  onChangeSortDirection(e) {
    this.clearGroupContext();
    this.panelList?.hide(undefined, { force: true });
    this.treeView.resetSelection();
    this.controller.onChangeSortDirection(e);
    this.columns.saveSort(
      this.controller.sortOption,
      this.controller.sortDescending
    );
  }

  #setSort(key, descending, userInitiated) {
    key =
      { lastVisitTime: "lastvisited", visitCount: "mostvisited" }[key] || key;
    this.clearGroupContext();
    this.panelList?.hide(undefined, { force: true });
    this.treeView.resetSelection();
    this.controller.sortOption = key;
    this.controller.sortDescending = descending;
    this.columns.saveSort(key, descending);
    if (userInitiated) {
      Glean.firefoxviewNext.sortHistoryTabs.record({
        sort_type: key,
        search_start: this.controller.searchQuery ? "true" : "false",
      });
    }
    this.controller.updateCache();
  }

  onSearchQuery(e) {
    this.clearGroupContext();
    this.panelList?.hide(undefined, { force: true });
    this.treeView.resetSelection();
    if (!this.recentBrowsing) {
      Glean.firefoxviewNext.searchInitiatedSearch.record({
        page: "history",
      });
    }
    this.controller.onSearchQuery(e);
    this.cumulativeSearches = this.controller.searchQuery
      ? this.cumulativeSearches + 1
      : 0;
  }

  async openMigrationWizard() {
    let migrationWizardDialog = this.migrationWizardDialog;

    if (migrationWizardDialog.open) {
      return;
    }

    await customElements.whenDefined("migration-wizard");

    // If we've been opened before, remove the old wizard and insert a
    // new one to put it back into its starting state.
    if (!migrationWizardDialog.firstElementChild) {
      let wizard = document.createElement("migration-wizard");
      wizard.toggleAttribute("dialog-mode", true);
      migrationWizardDialog.appendChild(wizard);
    }
    migrationWizardDialog.firstElementChild.requestState();

    this.migrationWizardDialog.addEventListener(
      "MigrationWizard:Close",
      function (e) {
        e.currentTarget.close();
      }
    );

    migrationWizardDialog.showModal();
  }

  updated() {
    if (
      this.contextGroup &&
      !this.controller.historyVisits.includes(this.contextGroup)
    ) {
      this.clearGroupContext();
      this.panelList?.hide(undefined, { force: true });
    }
    this.fullyUpdated = true;
    if (this.lists?.length) {
      this.toggleVisibilityInCardContainer();
    }
  }

  panelListTemplate() {
    let deleteLabel = "firefoxview-history-context-delete";
    if (this.contextGroup) {
      if (this.contextGroup.dateRange) {
        deleteLabel = "firefoxview-history-delete-period";
      } else {
        deleteLabel = this.contextGroup.domain
          ? "firefoxview-history-delete-sites"
          : "firefoxview-history-delete-local-files";
      }
    }
    return html`
      <panel-list
        slot="menu"
        data-tab-type="history"
        @hidden=${this.onHistoryMenuHidden}
      >
        <panel-item
          data-l10n-id="firefoxview-history-open-pages"
          @click=${this.openSelectedInTabs}
        ></panel-item>
        <panel-item
          data-l10n-id="firefoxview-history-bookmark-pages"
          @click=${this.bookmarkSelected}
        ></panel-item>
        <panel-item
          @click=${this.deleteFromHistory}
          data-l10n-id=${deleteLabel}
          data-l10n-attrs="accesskey"
        ></panel-item>
        <panel-item
          ?hidden=${!this.#forgetSiteTarget}
          @click=${this.forgetAboutThisSite}
          data-l10n-id="firefoxview-history-context-forget-site"
          data-l10n-attrs="accesskey"
        ></panel-item>
        <hr />
        <panel-item
          ?hidden=${!!this.contextGroup || this.selectedHistory.length !== 1}
          @click=${this.openInNewWindow}
          data-l10n-id="fxviewtabrow-open-in-window"
          data-l10n-attrs="accesskey"
        ></panel-item>
        <panel-item
          @click=${this.openInNewPrivateWindow}
          data-l10n-id="fxviewtabrow-open-in-private-window"
          data-l10n-attrs="accesskey"
          ?hidden=${!!this.contextGroup ||
          !lazy.PrivateBrowsingUtils.enabled ||
          this.selectedHistory.length !== 1}
        ></panel-item>
        <hr />
        <panel-item
          @click=${this.copyLink}
          data-l10n-id="fxviewtabrow-copy-link"
          data-l10n-attrs="accesskey"
        ></panel-item>
      </panel-list>
    `;
  }

  /**
   * The template to use for cards-container.
   */
  get cardsTemplate() {
    if (this.controller.searchResults) {
      return this.#searchResultsTemplate();
    } else if (!this.controller.isHistoryEmpty) {
      return this.#historyCardsTemplate();
    }
    return this.#emptyMessageTemplate();
  }

  #historyCardsTemplate() {
    let cardsTemplate = [];
    switch (
      this.controller.historyCache.sortOption ??
      this.controller.sortOption
    ) {
      case "date":
        cardsTemplate = this.controller.historyVisits.map(historyItem => {
          let dateArg = JSON.stringify({ date: historyItem.items[0].time });
          return html`<card-container>
            <h3
              slot="header"
              data-l10n-id=${historyItem.l10nId}
              data-l10n-args=${dateArg}
            ></h3>
            ${this.groupMenuTemplate(historyItem)}
            ${this.#historyListTemplate(
              historyItem.items,
              this.#groupLabel(historyItem),
              historyItem.l10nId.includes("prev-month") ? "dateTime" : "time"
            )}
          </card-container>`;
        });
        break;
      case "site":
        cardsTemplate = this.controller.historyVisits.map(historyItem => {
          return html`<card-container>
            <h3 slot="header" data-l10n-id=${ifDefined(historyItem.l10nId)}>
              ${historyItem.domain}
            </h3>
            ${this.groupMenuTemplate(historyItem)}
            ${this.#historyListTemplate(
              historyItem.items,
              this.#groupLabel(historyItem)
            )}
          </card-container>`;
        });
        break;
    }
    if (!cardsTemplate.length && this.controller.historyVisits.length) {
      cardsTemplate = html`<card-container toggleDisabled>
        <h3 slot="header" data-l10n-id="firefoxview-history-header"></h3>
        ${this.#historyListTemplate(this.controller.historyVisits[0].items)}
      </card-container>`;
    }
    return cardsTemplate;
  }

  #historyListTemplate(
    items,
    label = historyLocalization.formatValueSync("firefoxview-history-header"),
    dateTimeFormat = "dateTime"
  ) {
    const field =
      { lastvisited: "lastVisitTime", mostvisited: "visitCount" }[
        this.controller.sortOption
      ] || this.controller.sortOption;
    return html`<div slot="main" class="management-scroll">
      ${this.columns.headerTemplate(field, this.controller.sortDescending)}
      <view-tree-list
        style=${styleMap({ minInlineSize: `${this.columns.inlineSize}px` })}
        .managementColumns=${this.columns.visibleColumns}
        slot="main"
        inTree
        mediumView
        showFullUrl
        .label=${label}
        @contextmenu=${this.onContextMenu}
        secondaryActionClass="options-button"
        dateTimeFormat=${dateTimeFormat}
        hasPopup="menu"
        maxTabsLength=${this.maxTabsLength}
        .searchQuery=${this.controller.searchQuery}
        .tabItems=${items}
        @fxview-tab-list-primary-action=${this.onPrimaryAction}
        @fxview-tab-list-secondary-action=${this.onSecondaryAction}
      ></view-tree-list>
    </div>`;
  }

  #emptyMessageTemplate() {
    const nova = Services.prefs.getBoolPref("browser.nova.enabled", false);
    let descriptionHeader;
    let descriptionLabels;
    let descriptionLink;
    if (Services.prefs.getBoolPref(NEVER_REMEMBER_HISTORY_PREF, false)) {
      // History pref set to never remember history
      descriptionHeader = nova
        ? "firefoxview-dont-remember-history-empty-header-3"
        : "firefoxview-dont-remember-history-empty-header-2";
      descriptionLabels = [
        nova
          ? "firefoxview-dont-remember-history-empty-description-2"
          : "firefoxview-dont-remember-history-empty-description-one",
      ];
      descriptionLink = {
        url: "about:preferences#privacy",
        name: "history-settings-url-two",
      };
    } else {
      descriptionHeader = nova
        ? "firefoxview-history-empty-header-2"
        : "firefoxview-history-empty-header";
      descriptionLabels = nova
        ? ["firefoxview-history-empty-description-2"]
        : [
            "firefoxview-history-empty-description",
            "firefoxview-history-empty-description-two",
          ];
      descriptionLink = {
        url: "about:preferences#privacy",
        name: "history-settings-url",
      };
    }
    let asset = nova
      ? "chrome://browser/content/firefoxview/history-empty-nova.svg"
      : "chrome://browser/content/firefoxview/history-empty.svg";
    return html`
      <fxview-empty-state
        headerLabel=${descriptionHeader}
        .descriptionLabels=${descriptionLabels}
        .descriptionLink=${descriptionLink}
        class="empty-state history"
        ?isSelectedTab=${this.selectedTab}
        mainImageUrl=${asset}
      >
      </fxview-empty-state>
    `;
  }

  #searchResultsTemplate() {
    return html` <card-container toggleDisabled>
      <h3
        slot="header"
        data-l10n-id="firefoxview-search-results-header"
        data-l10n-args=${JSON.stringify({
          query: escapeHtmlEntities(this.controller.searchQuery),
        })}
      ></h3>
      ${when(
        this.controller.searchResults.length,
        () =>
          html`<h3
            slot="secondary-header"
            data-l10n-id="firefoxview-search-results-count"
            data-l10n-args=${JSON.stringify({
              count: this.controller.searchResults.length,
            })}
          ></h3>`
      )}
      ${this.#historyListTemplate(this.controller.searchResults)}
    </card-container>`;
  }

  render() {
    if (!this.selectedTab) {
      return null;
    }
    return html`
      <link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/firefoxview.css"
      />
      <link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/history.css"
      />
      <dialog id="migrationWizardDialog"></dialog>
      ${this.panelListTemplate()}
      <div class="sticky-container bottom-fade">
        <h2 class="page-header" data-l10n-id="firefoxview-history-header"></h2>
        <div class="history-sort-options">
          <div class="history-sort-option">
            <moz-input-search
              data-l10n-id="firefoxview-search-text-box-history"
              data-l10n-attrs="placeholder"
              @MozInputSearch:search=${this.onSearchQuery}
            ></moz-input-search>
          </div>
          <div
            class="history-sort-fields"
            role="radiogroup"
            data-l10n-id="firefoxview-history-sort-fields"
          >
            ${[
              ["date", "firefoxview-sort-history-by-date-label"],
              ["site", "firefoxview-sort-history-by-site-label"],
              ["title", "firefoxview-history-sort-name"],
              ["url", "firefoxview-history-sort-url"],
              ["tags", "firefoxview-management-field-tags"],
              ["lastvisited", "firefoxview-history-sort-last-visit"],
              ["mostvisited", "firefoxview-history-sort-visit-count"],
            ].map(
              ([value, label]) =>
                html`<div class="history-sort-option">
                  <input
                    type="radio"
                    id=${`sort-by-${value}`}
                    name="history-sort-option"
                    .value=${value}
                    ?checked=${this.controller.sortOption === value}
                    @click=${this.onChangeSortOption}
                  />
                  <label
                    is="moz-label"
                    for=${`sort-by-${value}`}
                    data-l10n-id=${label}
                  ></label>
                </div>`
            )}
          </div>
          <div
            class="history-sort-option"
            ?hidden=${!this.controller.isFlatSort}
          >
            <label
              for="history-sort-direction"
              data-l10n-id="firefoxview-sort-direction"
            ></label>
            <select
              id="history-sort-direction"
              @change=${this.onChangeSortDirection}
            >
              <option
                value="ascending"
                ?selected=${!this.controller.sortDescending}
                data-l10n-id="firefoxview-sort-ascending"
              ></option>
              <option
                value="descending"
                ?selected=${this.controller.sortDescending}
                data-l10n-id="firefoxview-sort-descending"
              ></option>
            </select>
          </div>
        </div>
      </div>
      ${this.columns.optionsTemplate()}
      <div
        class="cards-container"
        @keydown=${this.onHistoryKeydown}
        @card-container-toggle=${this.onCardToggle}
      >
        <card-container
          class="import-history-banner"
          hideHeader="true"
          ?hidden=${!this.controller.shouldShowImportBanner}
          role="group"
          aria-labelledby="header"
          aria-describedby="description"
        >
          <div slot="main">
            <div class="banner-text">
              <span
                data-l10n-id="firefoxview-import-history-header"
                id="header"
              ></span>
              <span
                data-l10n-id="firefoxview-import-history-description"
                id="description"
              ></span>
            </div>
            <div class="buttons">
              <moz-button
                type="primary"
                class="choose-browser"
                data-l10n-id="firefoxview-choose-browser-button"
                @click=${this.openMigrationWizard}
              ></moz-button>
              <moz-button
                class="close"
                type="icon ghost"
                data-l10n-id="firefoxview-import-history-close-button"
                @click=${() => this.controller.dismissImportHistory()}
              ></moz-button>
            </div>
          </div>
        </card-container>
        ${this.cardsTemplate}
      </div>
      ${null}
    `;
  }

  willUpdate() {
    this.fullyUpdated = false;
  }
}
customElements.define("view-history", HistoryInView);
