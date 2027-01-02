/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

import {
  html,
  styleMap,
  when,
} from "chrome://global/content/vendor/lit.all.mjs";

import { MozLitElement } from "chrome://global/content/lit-utils.mjs";
import { escapeHtmlEntities } from "chrome://browser/content/firefoxview/helpers.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://browser/content/firefoxview/bookmark-list.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://browser/content/firefoxview/bookmarks-file-menu.mjs";
import {
  BOOKMARK_COLUMNS,
  ManagementColumns,
  managementValueTemplate,
} from "./management-columns.mjs";

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserUtils: "resource://gre/modules/BrowserUtils.sys.mjs",
  DeferredTask: "resource://gre/modules/DeferredTask.sys.mjs",
  FaviconUtils: "moz-src:///toolkit/modules/FaviconUtils.sys.mjs",
  OpenInTabsUtils:
    "moz-src:///browser/components/tabbrowser/OpenInTabsUtils.sys.mjs",
  PlacesTransactions: "resource://gre/modules/PlacesTransactions.sys.mjs",
  PlacesUIUtils: "moz-src:///browser/components/places/PlacesUIUtils.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  TreeView: "moz-src:///browser/components/firefoxview/TreeView.sys.mjs",
});

ChromeUtils.defineLazyGetter(
  lazy,
  "profileName",
  () => Services.dirsvc.get("ProfD", Ci.nsIFile).leafName
);

const bookmarkFolderLocalization = new Localization(
  ["browser/firefoxView.ftl"],
  true
);

const METADATA_FIELDS = [
  ["title", "firefoxview-management-field-name"],
  ["url", "firefoxview-management-field-url"],
  ["tags", "firefoxview-management-field-tags"],
  ["lastVisitTime", "firefoxview-management-field-last-visit"],
  ["visitCount", "firefoxview-management-field-visit-count"],
  ["dateAdded", "firefoxview-management-field-added"],
  ["lastModified", "firefoxview-management-field-modified"],
];
const DATE_FIELDS = new Set(["lastVisitTime", "dateAdded", "lastModified"]);
const EDIT_COMMANDS = new Set([
  "cmd_undo",
  "cmd_redo",
  "cmd_cut",
  "cmd_copy",
  "cmd_paste",
  "cmd_delete",
  "cmd_selectAll",
]);

export class BookmarksTree extends MozLitElement {
  contextMenuId = "firefoxview-bookmarks-context-menu";

  static properties = {
    bookmarks: { type: Object },
    searchQuery: { type: String },
    searchResults: { type: Array },
    cutGuids: { type: Object },
    sortKey: { type: String },
    sortDescending: { type: Boolean },
  };

  static queries = {
    searchInput: "moz-input-search",
    bookmarkList: "bookmark-list",
  };

  #placesEventTypes = [
    "bookmark-added",
    "bookmark-removed",
    "bookmark-moved",
    "bookmark-title-changed",
    "bookmark-url-changed",
    "bookmark-tags-changed",
    "bookmark-time-changed",
    "purge-caches",
  ];

  #metadataByGuid = new Map();
  #nodesByURL = new Map();
  #hasPlaceQueries = false;
  #historyRefreshTask = null;
  #historyUpdatesPaused = false;
  #historyDirty = false;
  #historyEventTypes = ["page-visited", "page-removed", "history-cleared"];
  #onHistoryEvents = events => {
    if (
      this.#hasPlaceQueries ||
      !this.bookmarks.children ||
      events.some(
        event =>
          event.type === "history-cleared" || this.#nodesByURL.has(event.url)
      )
    ) {
      this.#historyDirty = true;
      if (!this.#historyUpdatesPaused) {
        this.#historyRefreshTask?.arm();
      }
    }
  };

  #editController = {
    supportsCommand: command =>
      EDIT_COMMANDS.has(command) && !!this.#getEditContext(),
    isCommandEnabled: command =>
      this.#isEditCommandEnabled(command, this.#getEditContext()),
    doCommand: command => this.#doEditCommand(command).catch(console.error),
    onEvent() {},
  };

  #clipboardOwner = null;
  #faviconRequests = new WeakMap();
  #bookmarksRevision = 0;
  #searchRevision = 0;

  #onPlacesEvents = async () => {
    const revision = ++this.#bookmarksRevision;
    ++this.#searchRevision;
    const bookmarks = await this.getBookmarksList();
    if (revision !== this.#bookmarksRevision) {
      return;
    }
    this.bookmarks = bookmarks;
    this.#metadataByGuid.clear();
    this.#nodesByURL.clear();
    this.#hasPlaceQueries = false;
    const collect = node => {
      this.#metadataByGuid.set(node.guid, node);
      if (node.url) {
        if (!this.#nodesByURL.has(node.url)) {
          this.#nodesByURL.set(node.url, []);
        }
        this.#nodesByURL.get(node.url).push(node);
      }
      this.#hasPlaceQueries ||= !!node.isPlaceContainer;
      node.children?.forEach(collect);
    };
    collect(bookmarks);
    await this.#refreshSearch();
  };

  #colorSchemeQuery = window.matchMedia("(prefers-color-scheme: dark)");

  #onColorSchemeChange = () => {
    if (this.bookmarkList) {
      for (const node of this.getNodesInOrder()) {
        if (
          node.type === "row" &&
          lazy.FaviconUtils.isSVGDataURI(node.item.icon)
        ) {
          node.domNode?.requestUpdate();
        }
      }
    }
  };

  #bookmarkIcon(url, icon) {
    return icon && !icon.startsWith("fake-favicon-uri:")
      ? icon
      : `page-icon:${url}`;
  }

  #onFaviconEvents = async events => {
    const icons = new Map();
    for (const { url, faviconUrl } of events) {
      const nodes = this.#nodesByURL.get(url);
      if (nodes) {
        const icon = this.#bookmarkIcon(url, faviconUrl);
        icons.set(url, icon);
        for (const node of nodes) {
          node.icon = icon;
        }
      }
    }
    if (!icons.size || !this.bookmarkList) {
      return;
    }
    const rows = this.getNodesInOrder()
      .filter(node => node.type === "row" && icons.has(node.item.url))
      .map(node => node.domNode)
      .filter(Boolean);
    const refreshes = rows.map(async row => {
      const request = {
        url: row.url,
        icon: icons.get(row.url),
      };
      this.#faviconRequests.set(row, request);
      row.favicon = "";
      await row.updateComplete;
      if (
        row.isConnected &&
        row.url === request.url &&
        this.#faviconRequests.get(row) === request
      ) {
        row.favicon = request.icon;
      }
    });
    await Promise.all(refreshes);
  };

  #expandedFolderGuids = new Set();

  #contextMenuItems = null;

  #initContextMenuItems() {
    const q = id => this._contextMenu.querySelector(id);
    const openAllBookmarks = q(
      "#firefoxview-bookmarks-context-open-all-bookmarks"
    );
    const sepOpenAll = q("#firefoxview-bookmarks-context-sep-open-all");
    const sortByName = q("#firefoxview-bookmarks-context-sort-by-name");
    const sepSort = q("#firefoxview-bookmarks-context-sep-sort");
    const openInTab = q("#firefoxview-bookmarks-context-open-in-tab");
    const openInWindow = q("#firefoxview-bookmarks-context-open-in-window");
    const sepOpenOptions = q("#firefoxview-bookmarks-context-sep-open-options");
    const sepEditCopy = q("#firefoxview-bookmarks-context-sep-edit-copy");
    const copyLink = q("#firefoxview-bookmarks-context-copy-link");
    const sepCutCopy = q("#firefoxview-bookmarks-context-sep-cut-copy");
    const cut = q("#firefoxview-bookmarks-context-cut");
    const copy = q("#firefoxview-bookmarks-context-copy");
    const openInContainerTab = q(
      "#firefoxview-bookmarks-context-open-in-container-tab"
    );
    const openInPrivateWindow = q(
      "#firefoxview-bookmarks-context-open-in-private-window"
    );
    const editBookmark = q("#firefoxview-bookmarks-context-edit-bookmark");
    const deleteBookmark = q("#firefoxview-bookmarks-context-delete-bookmark");
    const showInFolder = q("#firefoxview-bookmarks-context-show-in-folder");
    const sepAdd = q("#firefoxview-bookmarks-context-sep-add");
    const addBookmark = q("#firefoxview-bookmarks-context-add-bookmark");
    const addFolder = q("#firefoxview-bookmarks-context-add-folder");
    const addSeparator = q("#firefoxview-bookmarks-context-add-separator");
    this.#contextMenuItems = {
      folderItems: [openAllBookmarks, sepOpenAll, sepSort, sortByName],
      bookmarkItems: [
        openInTab,
        openInWindow,
        sepOpenOptions,
        sepEditCopy,
        copyLink,
      ],
      alwaysShownItems: [sepCutCopy, cut, copy],
      disabledForRootItems: [editBookmark, cut, deleteBookmark],
      openAllBookmarks,
      sepOpenAll,
      sortByName,
      sepSort,
      openInTab,
      openInWindow,
      sepOpenOptions,
      sepEditCopy,
      copyLink,
      sepCutCopy,
      cut,
      copy,
      openInContainerTab,
      openInPrivateWindow,
      editBookmark,
      deleteBookmark,
      showInFolder,
      sepAdd,
      addBookmark,
      addFolder,
      addSeparator,
      paste: q("#firefoxview-bookmarks-context-paste"),
    };
  }

  constructor() {
    super();
    this.clearDocument = this.clearDocument.bind(this);
    this.bookmarks = [];
    this.searchQuery = "";
    this.searchResults = [];
    this.cutGuids = new Set();
    this.columns = new ManagementColumns(this, {
      id: "bookmarks",
      definitions: BOOKMARK_COLUMNS,
      sortKeys: ["none", ...METADATA_FIELDS.map(([field]) => field)],
      onSort: (key, descending) => this.#setSort(key, descending),
    });
    this.sortKey = this.columns.sort?.key ?? "none";
    this.sortDescending = this.columns.sort?.descending ?? false;
    this.onSearchQuery = this.onSearchQuery.bind(this);
    this.treeView = new lazy.TreeView(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.#historyRefreshTask = new lazy.DeferredTask(() => {
      if (this.#historyUpdatesPaused) {
        return undefined;
      }
      this.#historyDirty = false;
      return this.#onPlacesEvents();
    }, 200);
    this.ready = this.#onPlacesEvents();
    this.documentGlobal.addEventListener("beforeunload", this.clearDocument);
    this.documentGlobal.addEventListener("unload", this.clearDocument);
    this._contextMenu = this.topWindow.document.getElementById(
      this.contextMenuId
    );
    lazy.PlacesUtils.observers.addListener(
      this.#placesEventTypes,
      this.#onPlacesEvents
    );
    this.#colorSchemeQuery.addEventListener(
      "change",
      this.#onColorSchemeChange
    );
    lazy.PlacesUtils.observers.addListener(
      ["favicon-changed"],
      this.#onFaviconEvents
    );
    lazy.PlacesUtils.observers.addListener(
      this.#historyEventTypes,
      this.#onHistoryEvents
    );
    this.addContextMenuListeners();
    this.documentGlobal.controllers.insertControllerAt(0, this.#editController);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    ++this.#bookmarksRevision;
    ++this.#searchRevision;
    this.#historyRefreshTask?.disarm();
    this.#historyRefreshTask = null;
    this.#historyDirty = false;
    lazy.PlacesUtils.observers.removeListener(
      this.#historyEventTypes,
      this.#onHistoryEvents
    );
    this.#metadataByGuid.clear();
    this.#nodesByURL.clear();
    this.documentGlobal.removeEventListener("beforeunload", this.clearDocument);
    this.documentGlobal.removeEventListener("unload", this.clearDocument);
    lazy.PlacesUtils.observers.removeListener(
      this.#placesEventTypes,
      this.#onPlacesEvents
    );
    this.#colorSchemeQuery.removeEventListener(
      "change",
      this.#onColorSchemeChange
    );
    lazy.PlacesUtils.observers.removeListener(
      ["favicon-changed"],
      this.#onFaviconEvents
    );
    this.removeContextMenuListeners();
    this.documentGlobal.controllers.removeController(this.#editController);
  }

  setHistoryUpdatesPaused(paused) {
    this.#historyUpdatesPaused = paused;
    if (paused) {
      this.#historyRefreshTask?.disarm();
    } else if (this.#historyDirty) {
      this.#historyDirty = false;
      this.ready = this.#onPlacesEvents();
    }
  }

  get topWindow() {
    return this.documentGlobal.browsingContext.topChromeWindow;
  }

  #onEditKeydown(event) {
    if (event.defaultPrevented || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    let command;
    if (event.getModifierState("Accel")) {
      if (key === "z") {
        command = event.shiftKey ? "redo" : "undo";
      } else if (!event.shiftKey) {
        command = { c: "copy", x: "cut", v: "paste", y: "redo" }[key];
      }
    } else if (!event.shiftKey && event.key === "Delete") {
      command = "delete";
    }
    if (!command) {
      return;
    }
    command = `cmd_${command}`;
    const context = this.#getEditContext();
    if (
      !context ||
      !event.composedPath().includes(context.focused.domNode) ||
      !this.#isEditCommandEnabled(command, context)
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.#editController.doCommand(command);
  }

  #getEditContext() {
    if (!this.isConnected || !this.bookmarkList) {
      return null;
    }
    const focused = this.getNodesInOrder().find(node =>
      node.domNode?.matches(":focus-within")
    );
    if (!focused) {
      return null;
    }
    const asBookmark = item => ({
      ...item,
      isFolder: Array.isArray(item.children),
      isSeparator: item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR,
      isRootFolder: lazy.PlacesUtils.isRootItem(item.bookmarkGuid),
    });
    const target = asBookmark(focused.item);
    const bookmarks = (
      this.treeView.isSelected(focused.list, target.guid)
        ? this.treeView.getSelectedTabItems()
        : [target]
    ).map(asBookmark);
    return { focused, target, bookmarks };
  }

  #isEditCommandEnabled(command, context) {
    if (!context) {
      return false;
    }
    const { focused, target, bookmarks } = context;
    switch (command) {
      case "cmd_undo":
        return lazy.PlacesTransactions.topUndoEntry != null;
      case "cmd_redo":
        return lazy.PlacesTransactions.topRedoEntry != null;
      case "cmd_copy":
        return !!bookmarks.length;
      case "cmd_cut":
        return (
          !!bookmarks.length &&
          bookmarks.every(
            item => item.bookmarkGuid && !item.isRootFolder && !item.tagName
          )
        );
      case "cmd_delete":
        return (
          !!bookmarks.length &&
          bookmarks.every(
            item => (item.bookmarkGuid || item.queryTag) && !item.isRootFolder
          )
        );
      case "cmd_paste":
        return (
          !this.searchQuery &&
          this.#canPasteAt(target) &&
          this.#hasClipboardData()
        );
      case "cmd_selectAll":
        return !!focused.list.tabItems.length;
      default:
        return false;
    }
  }

  async #doEditCommand(command) {
    const context = this.#getEditContext();
    if (!this.#isEditCommandEnabled(command, context)) {
      return;
    }
    switch (command) {
      case "cmd_undo":
        await lazy.PlacesTransactions.undo();
        break;
      case "cmd_redo":
        await lazy.PlacesTransactions.redo();
        break;
      case "cmd_copy":
        this.#copyBookmarks(context.bookmarks);
        break;
      case "cmd_cut":
        this.#cutBookmarks(context.bookmarks);
        break;
      case "cmd_paste":
        await this.#paste(context.target);
        break;
      case "cmd_delete":
        await this.#removeItems(context.bookmarks);
        break;
      case "cmd_selectAll":
        this.treeView.selectAllInList(context.focused.list);
        break;
    }
  }

  addContextMenuListeners() {
    this.addEventListener("contextmenu", this);
    this._contextMenu.addEventListener("command", this);
    this._contextMenu.addEventListener("popuphidden", this);
  }

  removeContextMenuListeners() {
    this.removeEventListener("contextmenu", this);
    if (this._contextMenu.bookmarkContext?.view === this) {
      this._contextMenu.hidePopup();
      delete this._contextMenu.bookmarkContext;
    }
    this._contextMenu.removeEventListener("command", this);
    this._contextMenu.removeEventListener("popuphidden", this);
  }

  findTriggerNode(e, localName) {
    let elements = [
      e.explicitOriginalTarget,
      e.originalTarget.flattenedTreeParentNode,
      // Event might be in shadow DOM, check the host element.
      e.explicitOriginalTarget.flattenedTreeParentNode.getRootNode().host,
      e.originalTarget.flattenedTreeParentNode.getRootNode().host,
    ];
    for (let el of elements) {
      if (el?.localName == localName) {
        return el;
      }
    }
    return null;
  }

  clearDocument() {
    this.documentGlobal.document.body.textContent = "";
  }

  stylesheet() {
    return html`
      <link
        rel="stylesheet"
        href="chrome://browser/content/firefoxview/bookmarks-tree.css"
      />
    `;
  }

  handleEvent(event) {
    if (event.type === "contextmenu") {
      this.handleContextMenuEvent(event);
      if (!event.defaultPrevented && this.triggerNode) {
        event.preventDefault();
        this._contextMenu.bookmarkContext = {
          view: this,
          node: this.triggerNode,
        };
        this._contextMenu.openPopupAtScreen(
          event.screenX,
          event.screenY,
          true,
          event
        );
      }
    } else if (this._contextMenu.bookmarkContext?.view === this) {
      if (event.type === "command") {
        this.handleCommandEvent(event);
      } else if (
        event.type === "popuphidden" &&
        event.target === this._contextMenu
      ) {
        delete this._contextMenu.bookmarkContext;
      }
    }
  }

  async firstUpdated() {
    for (const guid of this.documentGlobal.history.state
      ?.bookmarksExpandedFolders ?? []) {
      this.#expandedFolderGuids.add(guid);
    }
    await this.ready;
    this.requestUpdate();
  }

  getNodesInOrder() {
    const nodes = [];
    this.#collectNodesFromList(this.bookmarkList, nodes);
    return nodes;
  }

  #collectNodesFromList(list, nodes) {
    for (const [index, item] of list.tabItems.entries()) {
      const isFolder = Array.isArray(item.children);
      if (isFolder) {
        this.#collectNodesFromFolder(item, index, list, nodes);
      } else {
        nodes.push({
          list,
          item,
          index,
          type: item.url ? "row" : "separator",
          get domNode() {
            return list.shadowRoot.querySelector(
              `[data-guid="${CSS.escape(item.guid)}"]`
            );
          },
        });
      }
    }
  }

  #collectNodesFromFolder(folder, index, list, nodes) {
    const isExpanded = this.#expandedFolderGuids.has(folder.guid);
    if (folder.children.length) {
      nodes.push({
        list,
        item: folder,
        index,
        type: "folder",
        get domNode() {
          return list.shadowRoot.querySelector(
            `summary[data-guid="${CSS.escape(folder.guid)}"]`
          );
        },
      });
      if (isExpanded) {
        const sublist = list.findSublistForGuid(folder.guid);
        if (sublist) {
          this.#collectNodesFromList(sublist, nodes);
        }
      }
    } else {
      nodes.push({
        list,
        item: folder,
        index,
        type: "empty-folder",
        get domNode() {
          return list.shadowRoot.querySelector(
            `[data-guid="${CSS.escape(folder.guid)}"]`
          );
        },
      });
    }
  }

  setExpanded(node, expanded) {
    if (node.type === "folder") {
      const sublist = node.list?.findSublistForGuid(node.item.guid);
      const details = sublist?.closest("details");
      if (details && details.open !== expanded) {
        details.open = expanded;
        if (expanded) {
          this.#expandedFolderGuids.add(node.item.guid);
        } else {
          this.#expandedFolderGuids.delete(node.item.guid);
        }
        return true;
      }
      return false;
    }
    return false;
  }

  onPrimaryAction(e) {
    const { originalEvent } = e.detail;
    const row = e.originalTarget;
    const list = row.getRootNode().host;

    if (originalEvent.shiftKey) {
      list.dispatchEvent(
        new CustomEvent("shift-select", {
          bubbles: true,
          composed: true,
          detail: { row },
        })
      );
      return;
    }

    const anchorEvent = new CustomEvent("set-anchor", {
      bubbles: true,
      composed: true,
      detail: { guid: row.guid },
    });

    if (
      (originalEvent.type === "click" &&
        originalEvent.getModifierState("Accel")) ||
      (originalEvent.type === "keydown" && originalEvent.code === "Space")
    ) {
      list.toggleRowSelection(row.guid);
      list.dispatchEvent(anchorEvent);
      return;
    }

    this.treeView.resetSelection();
    list.dispatchEvent(anchorEvent);
    const where = lazy.BrowserUtils.whereToOpenLink(originalEvent, false, true);
    this.#openLink(
      this.#bookmarkFromRow(row),
      where === "current" ? "tab" : where,
      { inBackground: false }
    );
    Glean.browserUiInteraction.firefoxviewBookmarks.open_bookmark.add(1);
  }

  #bookmarkFromRow(row) {
    const item = row
      .getRootNode()
      .host.tabItems.find(bookmark => bookmark.guid === row.guid);
    return item ? { ...item, title: row.title, url: row.url } : null;
  }

  handleContextMenuEvent(e) {
    const row = this.findTriggerNode(e, "bookmark-row");
    let triggerList = row?.getRootNode().host;
    this.triggerNode = row ? this.#bookmarkFromRow(row) : null;
    if (!this.triggerNode) {
      const separatorEl = this.#findSeparatorElement(e);
      if (separatorEl) {
        triggerList = separatorEl.getRootNode().host;
        this.triggerNode = {
          guid: separatorEl.guid,
          bookmarkGuid: separatorEl.guid,
          isSeparator: true,
        };
      } else {
        const folderEl = this.#findFolderElement(e);
        if (folderEl) {
          triggerList = folderEl.getRootNode().host;
          const isEmpty = folderEl.classList.contains("bookmark-folder-label");
          const title =
            folderEl
              .querySelector(".bookmark-folder-title")
              ?.textContent.trim() ?? "";
          const folderKind = folderEl.dataset.folderKind;
          const children = folderEl.querySelector("bookmark-list")?.tabItems;
          const item = folderEl
            .getRootNode()
            .host.tabItems.find(bookmark => bookmark.guid === folderEl.guid);
          this.triggerNode = {
            ...item,
            guid: folderEl.guid,
            title,
            children,
            isFolder: true,
            isEmpty,
            isRootFolder: lazy.PlacesUtils.isRootItem(folderEl.guid),
            isPlaceContainer:
              folderKind === "place-container" || folderKind === "tags-root",
            isTagContainer: folderKind === "tag-container",
            isTagsRoot: folderKind === "tags-root",
          };
        } else if (this.findTriggerNode(e, "moz-input-search")) {
          return;
        } else {
          e.preventDefault();
          return;
        }
      }
    }
    const isFolder = !!this.triggerNode.isFolder;
    const isSeparator = !!this.triggerNode.isSeparator;
    const isBookmark = !isFolder && !isSeparator;
    const isEmpty = !!this.triggerNode.isEmpty;
    const isRootFolder = !!this.triggerNode.isRootFolder;

    if (!this.#contextMenuItems) {
      this.#initContextMenuItems();
    }

    const selectedItems = this.treeView.getSelectedTabItems();
    const isMultiSelect =
      selectedItems.length > 1 &&
      this.treeView.isSelected(triggerList, this.triggerNode.guid);
    this.selectedItems = isMultiSelect ? selectedItems : null;

    if (isMultiSelect) {
      this.#configureMultiSelectContextMenu(selectedItems);
      return;
    }

    if (this.triggerNode.isPlaceContainer || this.triggerNode.isTagContainer) {
      this.#configureSmartFolderContextMenu(this.triggerNode);
      return;
    }

    const {
      folderItems,
      bookmarkItems,
      alwaysShownItems,
      disabledForRootItems,
      openAllBookmarks,
      sortByName,
      openInContainerTab,
      openInWindow,
      openInPrivateWindow,
      editBookmark,
      deleteBookmark,
      showInFolder,
      copyLink,
      sepEditCopy,
      sepAdd,
      addBookmark,
      addFolder,
      addSeparator,
      paste,
    } = this.#contextMenuItems;

    for (const el of folderItems) {
      el.hidden = !isFolder;
    }
    for (const el of bookmarkItems) {
      el.hidden = !isBookmark;
    }
    for (const el of alwaysShownItems) {
      el.hidden = false;
    }
    const isVirtual = !this.triggerNode.bookmarkGuid;
    for (const el of disabledForRootItems) {
      el.disabled = isRootFolder || isVirtual;
    }

    openInContainerTab.hidden =
      !isBookmark ||
      lazy.PrivateBrowsingUtils.isWindowPrivate(this.topWindow) ||
      !Services.prefs.getBoolPref("privacy.userContext.enabled", false);
    openInWindow.hidden =
      !isBookmark || lazy.PrivateBrowsingUtils.isWindowPrivate(this.topWindow);
    openInPrivateWindow.hidden =
      !isBookmark || !lazy.PrivateBrowsingUtils.enabled;
    editBookmark.hidden = isSeparator;
    paste.hidden =
      !this.#canPasteAt(this.triggerNode) || !this.#hasClipboardData();

    this.#contextMenuItems.cut.disabled ||= !!this.triggerNode.tagName;

    const isSearchResult = isBookmark && !!this.searchQuery;
    showInFolder.hidden = !isSearchResult;
    if (isSearchResult) {
      copyLink.hidden = true;
      paste.hidden = true;
      sepEditCopy.hidden = true;
      sepAdd.hidden = true;
      addBookmark.hidden = true;
      addFolder.hidden = true;
      addSeparator.hidden = true;
    } else {
      const cannotInsert = !this.#canCreateAt(this.triggerNode);
      sepAdd.hidden = cannotInsert;
      addBookmark.hidden = cannotInsert;
      addFolder.hidden = cannotInsert;
      addSeparator.hidden = cannotInsert;
    }

    if (isFolder) {
      const hasBookmarkItems = !!this.#getBookmarkLinks([this.triggerNode])
        .length;
      openAllBookmarks.disabled = isEmpty || !hasBookmarkItems;
    } else {
      openAllBookmarks.disabled = isEmpty;
    }
    openAllBookmarks.setAttribute("data-l10n-id", "places-open-all-bookmarks");
    sortByName.disabled = isEmpty;

    let deleteLabelId;
    if (this.triggerNode.tagName && !isFolder) {
      deleteLabelId = "places-untag-bookmark";
    } else if (isFolder) {
      deleteLabelId = "places-delete-folder";
    } else if (isSeparator) {
      deleteLabelId = "text-action-delete";
    } else {
      deleteLabelId = "places-delete-bookmark";
    }
    deleteBookmark.setAttribute("data-l10n-id", deleteLabelId);
    if (isFolder || deleteLabelId === "places-delete-bookmark") {
      deleteBookmark.setAttribute(
        "data-l10n-args",
        JSON.stringify({ count: 1 })
      );
    } else {
      deleteBookmark.removeAttribute("data-l10n-args");
    }
    editBookmark.setAttribute(
      "data-l10n-id",
      isFolder ? "places-edit-folder2" : "places-edit-bookmark"
    );
  }

  #configureSmartFolderContextMenu(node) {
    const isTagContainer = !!node.isTagContainer;
    const isTagsRoot = !!node.isTagsRoot;
    const {
      openAllBookmarks,
      sepOpenAll,
      sortByName,
      sepSort,
      openInTab,
      openInWindow,
      sepOpenOptions,
      sepEditCopy,
      copyLink,
      sepCutCopy,
      cut,
      copy,
      openInContainerTab,
      openInPrivateWindow,
      editBookmark,
      deleteBookmark,
      showInFolder,
      sepAdd,
      addBookmark,
      addFolder,
      addSeparator,
      paste,
    } = this.#contextMenuItems;

    openAllBookmarks.hidden = false;
    openAllBookmarks.disabled =
      isTagsRoot || !this.#getBookmarkLinks([node]).length;
    openAllBookmarks.setAttribute(
      "data-l10n-id",
      isTagContainer ? "places-open-all-bookmarks" : "places-open-all-in-tabs"
    );
    sepOpenAll.hidden = false;

    openInTab.hidden = true;
    openInContainerTab.hidden = true;
    openInWindow.hidden = true;
    openInPrivateWindow.hidden = true;
    sepOpenOptions.hidden = true;
    showInFolder.hidden = true;

    editBookmark.hidden = false;
    editBookmark.disabled = !node.bookmarkGuid && !node.queryTag;
    editBookmark.setAttribute("data-l10n-id", "places-edit-generic");

    deleteBookmark.hidden = false;
    deleteBookmark.disabled = !node.bookmarkGuid && !node.queryTag;
    deleteBookmark.setAttribute("data-l10n-id", "text-action-delete");
    deleteBookmark.removeAttribute("data-l10n-args");

    sepSort.hidden = true;
    sortByName.hidden = true;

    sepCutCopy.hidden = false;
    cut.hidden = !node.bookmarkGuid;
    cut.disabled = !node.bookmarkGuid;
    copy.hidden = false;
    paste.hidden = !this.#canPasteAt(node) || !this.#hasClipboardData();

    sepEditCopy.hidden = true;
    copyLink.hidden = true;

    const canCreate = this.#canCreateAt(node);
    sepAdd.hidden = !canCreate;
    addBookmark.hidden = !canCreate;
    addFolder.hidden = !canCreate;
    addSeparator.hidden = !canCreate;
  }

  #configureMultiSelectContextMenu(selectedItems) {
    const {
      openAllBookmarks,
      sepOpenAll,
      sortByName,
      sepSort,
      openInTab,
      openInWindow,
      sepOpenOptions,
      sepEditCopy,
      copyLink,
      sepCutCopy,
      cut,
      copy,
      openInContainerTab,
      openInPrivateWindow,
      editBookmark,
      deleteBookmark,
      showInFolder,
      paste,
    } = this.#contextMenuItems;

    openAllBookmarks.hidden = false;
    openAllBookmarks.disabled = !this.#getBookmarkLinks(selectedItems).length;
    openAllBookmarks.setAttribute("data-l10n-id", "places-open-all-bookmarks");
    sepOpenAll.hidden = false;

    openInTab.hidden = true;
    openInContainerTab.hidden = true;
    openInWindow.hidden = true;
    openInPrivateWindow.hidden = true;
    sepOpenOptions.hidden = true;
    showInFolder.hidden = true;

    editBookmark.hidden = false;
    editBookmark.disabled = true;
    editBookmark.setAttribute("data-l10n-id", "places-edit-bookmark");

    deleteBookmark.hidden = false;
    deleteBookmark.disabled = selectedItems.some(
      item =>
        (!item.bookmarkGuid && !item.queryTag) ||
        lazy.PlacesUtils.isRootItem(item.bookmarkGuid)
    );
    deleteBookmark.setAttribute(
      "data-l10n-id",
      selectedItems.every(item => item.tagName)
        ? "places-untag-bookmark"
        : "places-delete-bookmark"
    );
    deleteBookmark.setAttribute(
      "data-l10n-args",
      JSON.stringify({ count: selectedItems.length })
    );

    sepSort.hidden = true;
    sortByName.hidden = true;

    sepCutCopy.hidden = false;
    cut.hidden = false;
    cut.disabled = selectedItems.some(
      item =>
        !item.bookmarkGuid ||
        item.tagName ||
        lazy.PlacesUtils.isRootItem(item.bookmarkGuid)
    );
    copy.hidden = false;
    paste.hidden =
      !this.#canPasteAt(this.triggerNode) || !this.#hasClipboardData();

    sepEditCopy.hidden = true;
    copyLink.hidden = true;
    const canCreate = this.#canCreateAt(this.triggerNode);
    for (const item of ["sepAdd", "addBookmark", "addFolder", "addSeparator"]) {
      this.#contextMenuItems[item].hidden = !canCreate;
    }
  }

  #findSeparatorElement(e) {
    const candidates = [
      e.explicitOriginalTarget,
      e.originalTarget.flattenedTreeParentNode,
      e.explicitOriginalTarget.flattenedTreeParentNode?.getRootNode().host,
      e.originalTarget.flattenedTreeParentNode?.getRootNode().host,
    ];
    for (const el of candidates) {
      if (el?.classList?.contains("bookmark-separator")) {
        return el;
      }
    }
    return null;
  }

  #findFolderElement(e) {
    const candidates = [
      e.explicitOriginalTarget,
      e.originalTarget.flattenedTreeParentNode,
      e.explicitOriginalTarget.flattenedTreeParentNode?.getRootNode().host,
      e.originalTarget.flattenedTreeParentNode?.getRootNode().host,
    ];
    for (const el of candidates) {
      if (el?.localName === "summary") {
        const details = el.parentElement;
        if (details?.guid) {
          return details;
        }
      }
      if (el?.localName === "details" && el.guid) {
        return el;
      }
    }
    for (const el of e.composedPath()) {
      if (el?.classList?.contains("bookmark-folder-label")) {
        return el;
      }
    }
    return null;
  }

  #openLink(bookmark, where, options = {}) {
    if (!bookmark?.url) {
      return false;
    }
    return lazy.PlacesUIUtils.openURIIn(bookmark.url, where, this.topWindow, {
      isBookmark: !!bookmark.bookmarkGuid,
      ...options,
    });
  }

  handleCommandEvent(e) {
    if (e.target.hasAttribute("data-usercontextid")) {
      const userContextId = parseInt(
        e.target.getAttribute("data-usercontextid")
      );
      this.#openLink(this.triggerNode, "tab", {
        userContextId,
        eventDetail: { containerSource: "firefoxview_bookmarks_context_menu" },
      });
      Glean.browserUiInteraction.firefoxviewBookmarks.open_in_new_container_tab.add(
        1
      );
      return;
    }
    let label;
    switch (e.target.id) {
      case "firefoxview-bookmarks-context-open-all-bookmarks":
        this.#openBookmarks(this.selectedItems ?? [this.triggerNode]);
        break;
      case "firefoxview-bookmarks-context-sort-by-name":
        this.#sortByName();
        label = "sort_bookmarks_by_name";
        break;
      case "firefoxview-bookmarks-context-open-in-tab":
        this.#openLink(this.triggerNode, "tab");
        label = "open_in_new_tab";
        break;
      case "firefoxview-bookmarks-context-open-in-window":
        this.#openLink(this.triggerNode, "window", {
          private: false,
        });
        label = "open_in_new_window";
        break;
      case "firefoxview-bookmarks-context-open-in-private-window":
        this.#openLink(this.triggerNode, "window", {
          private: true,
        });
        label = "open_in_private_window";
        break;
      case "firefoxview-bookmarks-context-edit-bookmark":
        this.#editBookmarkOrFolder(this.triggerNode);
        break;
      case "firefoxview-bookmarks-context-delete-bookmark":
        this.#removeItems(this.selectedItems ?? [this.triggerNode]);
        break;
      case "firefoxview-bookmarks-context-show-in-folder":
        this.showInFolder(this.triggerNode.guid).catch(console.error);
        break;
      case "firefoxview-bookmarks-context-copy-link":
        lazy.BrowserUtils.copyLink(
          this.triggerNode.url,
          this.triggerNode.title
        );
        label = "copy_bookmark_url";
        break;
      case "firefoxview-bookmarks-context-add-bookmark":
        this.#addItem("bookmark");
        break;
      case "firefoxview-bookmarks-context-add-folder":
        this.#addItem("folder");
        break;
      case "firefoxview-bookmarks-context-add-separator":
        this.#addSeparator();
        label = "add_separator";
        break;
      case "firefoxview-bookmarks-context-cut":
        this.#cutBookmarks(this.selectedItems ?? [this.triggerNode]);
        label = "cut_bookmark";
        break;
      case "firefoxview-bookmarks-context-copy":
        this.#copyBookmarks(this.selectedItems ?? [this.triggerNode]);
        break;
      case "firefoxview-bookmarks-context-paste":
        this.#paste(this.triggerNode);
        break;
    }
    if (label) {
      Glean.browserUiInteraction.firefoxviewBookmarks[label].add(1);
    }
  }

  onSecondaryAction(e) {
    this.#removeItems([this.#bookmarkFromRow(e.detail.item)]);
  }

  async #editBookmarkOrFolder(bookmark) {
    if (!bookmark.bookmarkGuid && bookmark.queryTag) {
      const query = lazy.PlacesUtils.history.getNewQuery();
      query.tags = [bookmark.queryTag];
      const result = lazy.PlacesUtils.history.executeQuery(
        query,
        lazy.PlacesUtils.history.getNewQueryOptions()
      );
      await lazy.PlacesUIUtils.showBookmarkDialog(
        { action: "edit", node: result.root },
        this.topWindow
      );
      return;
    }
    if (
      !bookmark.bookmarkGuid ||
      lazy.PlacesUtils.isRootItem(bookmark.bookmarkGuid)
    ) {
      throw new Error("Only non-root bookmarks can be edited.");
    }
    const fetchInfo = await lazy.PlacesUtils.bookmarks.fetch({
      guid: bookmark.bookmarkGuid,
    });
    if (!fetchInfo) {
      return;
    }
    const node =
      await lazy.PlacesUIUtils.promiseNodeLikeFromFetchInfo(fetchInfo);
    const guid = await lazy.PlacesUIUtils.showBookmarkDialog(
      { action: "edit", node },
      this.topWindow
    );
    const outcome = guid ? "confirmed" : "cancelled";
    const labelPrefix =
      fetchInfo.type === lazy.PlacesUtils.bookmarks.TYPE_FOLDER
        ? "rename_bookmark_folder"
        : "edit_bookmark";
    Glean.browserUiInteraction.firefoxviewBookmarks[
      `${labelPrefix}_${outcome}`
    ].add(1);
  }

  async #removeItems(bookmarks) {
    if (
      bookmarks.some(
        bookmark =>
          !bookmark ||
          (!bookmark.bookmarkGuid && !bookmark.queryTag) ||
          lazy.PlacesUtils.isRootItem(bookmark.bookmarkGuid)
      )
    ) {
      throw new Error("Only non-root bookmarks can be removed.");
    }
    const transactions = [];
    const removedTags = new Set(
      bookmarks
        .filter(item => !item.bookmarkGuid && item.queryTag)
        .map(item => item.queryTag)
    );
    for (const tag of removedTags) {
      const urls = new Set();
      await lazy.PlacesUtils.bookmarks.fetch({ tags: [tag] }, item =>
        urls.add(item.url.href)
      );
      if (urls.size) {
        transactions.push(
          lazy.PlacesTransactions.Untag({ urls: [...urls], tags: [tag] })
        );
      }
    }
    const untagged = new Set();
    for (const bookmark of bookmarks.filter(item => item.tagName)) {
      const membership = JSON.stringify([bookmark.url, bookmark.tagName]);
      if (!untagged.has(membership)) {
        untagged.add(membership);
        transactions.push(
          lazy.PlacesTransactions.Untag({
            urls: [bookmark.url],
            tags: [bookmark.tagName],
          })
        );
      }
    }
    const guids = new Set(
      this.getTransferItems(
        bookmarks.filter(item => item.bookmarkGuid && !item.tagName)
      ).map(item => item.bookmarkGuid)
    );
    if (guids.size) {
      transactions.push(lazy.PlacesTransactions.Remove({ guids: [...guids] }));
    }
    await lazy.PlacesTransactions.batch(transactions);
  }

  async showInFolder(guid) {
    ++this.#searchRevision;
    this.searchQuery = "";
    this.searchResults = [];
    if (this.searchInput) {
      this.searchInput.value = "";
    }

    const fetchInfo = await lazy.PlacesUtils.bookmarks.fetch({ guid }, null, {
      includePath: true,
    });
    if (!fetchInfo) {
      return null;
    }
    for (const ancestor of fetchInfo.path ?? []) {
      this.#expandedFolderGuids.add(ancestor.guid);
    }
    this.#expandedFolderGuids.add(fetchInfo.parentGuid);
    this.documentGlobal.history.replaceState(
      { bookmarksExpandedFolders: [...this.#expandedFolderGuids] },
      ""
    );

    // #expandedFolderGuids is mutated in place, so Lit can't detect the
    // change; request an update explicitly so the tree re-renders with the
    // ancestor folders expanded before we scroll to the row.
    this.requestUpdate();
    await this.updateComplete;
    const list = await this.#renderAncestorChain(fetchInfo, guid);
    return list ? this.#scrollAndFocusItem(list, guid) : null;
  }

  /**
   * Walk from the root list down to the target's parent, forcing each list to
   * render the virtual-list chunk holding the next folder in the path. Without
   * this, a folder or row far enough down a long list never renders and can't
   * be found, selected or scrolled to.
   *
   * @param {object} fetchInfo A Places fetch result with `path` included.
   * @param {string} guid The guid of the bookmark being revealed.
   */
  async #renderAncestorChain(fetchInfo, guid) {
    // `path` runs from a folder shown at top level down to and
    // including the bookmark's parent.
    let list = this.bookmarkList;
    for (const ancestor of fetchInfo.path ?? []) {
      // A folder Places reports can be missing from the rendered tree (see
      // renderItemForGuid), leaving nothing deeper to descend into.
      if (!(await list?.renderItemForGuid(ancestor.guid))) {
        return null;
      }
      list = list.findSublistForGuid(ancestor.guid);
    }
    return (await list?.renderItemForGuid(guid)) ? list : null;
  }

  async #scrollAndFocusItem(list, guid) {
    const element = await this.#waitForElement(() =>
      list.shadowRoot.querySelector(`[data-guid="${CSS.escape(guid)}"]`)
    );
    if (!element) {
      return null;
    }
    this.treeView.resetSelection();
    this.treeView.selectRowInList(list, guid);
    await list.requestVirtualListUpdate();
    element.scrollIntoView({ block: "nearest" });
    (element.mainEl ?? element).focus();
    return element;
  }

  async #waitForElement(probe, { maxFrames = 60 } = {}) {
    for (let i = 0; i < maxFrames; i++) {
      const found = probe();
      if (found) {
        return found;
      }
      await this.bookmarkList?.updateComplete;
      await new Promise(resolve =>
        this.documentGlobal.requestAnimationFrame(resolve)
      );
    }
    return probe();
  }

  async #addItem(type) {
    const dialogInfo = { action: "add", type };
    const defaultInsertionPoint = await this.#getInsertionPoint();
    if (defaultInsertionPoint) {
      dialogInfo.defaultInsertionPoint = defaultInsertionPoint;
      // The folder picker ignores the insertion index, so hide it to honor the
      // position derived from the right-clicked node.
      dialogInfo.hiddenRows = ["folderPicker"];
    }
    const guid = await lazy.PlacesUIUtils.showBookmarkDialog(
      dialogInfo,
      this.topWindow
    );
    const outcome = guid ? "confirmed" : "cancelled";
    const label =
      type === "folder"
        ? `add_bookmark_folder_${outcome}`
        : `add_bookmark_${outcome}`;
    Glean.browserUiInteraction.firefoxviewBookmarks[label].add(1);
  }

  /**
   * Builds the insertion point for a new item added from the context menu,
   * based on the right-clicked node. Right-clicking a folder inserts at the
   * end of that folder, while right-clicking a bookmark or separator inserts
   * just before it. Returns undefined when the right-clicked bookmark can no
   * longer be fetched (e.g. it was removed between opening the menu and
   * confirming the dialog), so the dialog falls back to its default parent.
   *
   * @returns {Promise<?{guid: string, getIndex: function(): number}>}
   */
  async #getInsertionPoint() {
    const viewSorted = this.sortKey !== "none";
    const node = this.triggerNode;
    if (node.isFolder) {
      const guid = node.targetFolderGuid || node.bookmarkGuid;
      if (!guid || (node.isPlaceContainer && !node.targetFolderGuid)) {
        return undefined;
      }
      const folder = await lazy.PlacesUtils.bookmarks.fetch({ guid });
      if (folder?.type !== lazy.PlacesUtils.bookmarks.TYPE_FOLDER) {
        return undefined;
      }
      return {
        guid,
        getIndex: () => lazy.PlacesUtils.bookmarks.DEFAULT_INDEX,
      };
    }
    if (!node.bookmarkGuid) {
      return undefined;
    }
    const fetchInfo = await lazy.PlacesUtils.bookmarks.fetch({
      guid: node.bookmarkGuid,
    });
    if (!fetchInfo) {
      return undefined;
    }
    return {
      guid: fetchInfo.parentGuid,
      getIndex: () =>
        viewSorted ? lazy.PlacesUtils.bookmarks.DEFAULT_INDEX : fetchInfo.index,
    };
  }

  async #addSeparator() {
    const insertionPoint = await this.#getInsertionPoint();
    if (!insertionPoint) {
      return;
    }
    await lazy.PlacesTransactions.NewSeparator({
      parentGuid: insertionPoint.guid,
      index: await insertionPoint.getIndex(),
    }).transact();
  }

  #getBookmarkLinks(bookmarks) {
    const seen = new Set();
    return bookmarks
      .flatMap(item => (Array.isArray(item.children) ? item.children : [item]))
      .filter(item => {
        const key = item.bookmarkGuid || item.guid;
        if (!item.url || item.url.startsWith("place:") || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
  }

  async #openBookmarks(bookmarks) {
    const links = this.#getBookmarkLinks(bookmarks);
    if (!links.length) {
      return;
    }
    if (!lazy.OpenInTabsUtils.confirmOpenInTabs(links.length, this.topWindow)) {
      return;
    }
    Glean.browserUiInteraction.firefoxviewBookmarks.open_all_bookmarks.add(1);
    for (const link of links) {
      this.#openLink(link, "tab", { inBackground: true });
    }
  }

  async #sortByName() {
    await lazy.PlacesTransactions.SortByName(this.triggerNode.guid).transact();
  }

  #cutBookmarks(bookmarks) {
    if (
      bookmarks.some(
        bookmark =>
          !bookmark.bookmarkGuid ||
          bookmark.tagName ||
          lazy.PlacesUtils.isRootItem(bookmark.bookmarkGuid)
      )
    ) {
      throw new Error("Only bookmarks can be cut.");
    }
    this.#copyBookmarksToClipboard(bookmarks, "cut");
  }

  #copyBookmarks(bookmarks) {
    this.#copyBookmarksToClipboard(bookmarks, "copy");
  }

  getTransferItems(items) {
    const uniqueItems = new Map(items.map(item => [item.guid, item]));
    const selectedFolders = new Set(
      items
        .filter(
          item =>
            item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER &&
            !item.isPlaceContainer &&
            !lazy.PlacesUtils.isRootItem(item.guid)
        )
        .map(item => item.bookmarkGuid)
    );
    const descendants = new Set();
    const collect = (node, covered = false) => {
      if (covered) {
        descendants.add(node.bookmarkGuid);
      }
      if (node.isPlaceContainer) {
        return;
      }
      for (const child of node.children ?? []) {
        collect(child, covered || selectedFolders.has(node.bookmarkGuid));
      }
    };
    collect(this.bookmarks);
    return [...uniqueItems.values()].filter(
      item => !item.bookmarkGuid || !descendants.has(item.bookmarkGuid)
    );
  }

  getTransferData(items) {
    const transferItems = this.getTransferItems(items);
    const payloads = transferItems.map(item => {
      if (lazy.PlacesUtils.isRootItem(item.guid)) {
        return lazy.PlacesUtils.bookmarks.createVirtualLinkToRoot(item);
      }
      let type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE;
      if (
        item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR ||
        item.isSeparator
      ) {
        type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR;
      } else if (
        item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER &&
        !item.isPlaceContainer
      ) {
        type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER;
      }
      return {
        type,
        itemGuid: item.bookmarkGuid ?? undefined,
        instanceId: lazy.PlacesUtils.instanceId,
        title: item.title,
        uri: item.url ?? item.uri,
      };
    });
    const flavors = new Map([
      [
        lazy.PlacesUtils.TYPE_X_MOZ_PLACE,
        payloads.map(item => JSON.stringify(item)).join(","),
      ],
    ]);
    const urls = payloads.filter(item => item.uri);
    if (urls.length) {
      flavors.set(
        lazy.PlacesUtils.TYPE_X_MOZ_URL,
        urls
          .map(item => `${item.uri}${lazy.PlacesUtils.endl}${item.title ?? ""}`)
          .join(lazy.PlacesUtils.endl)
      );
    }
    const representations = transferItems.map(item =>
      this.#clipboardRepresentation(item)
    );
    const htmlText = representations
      .map(item => item.html)
      .filter(Boolean)
      .join(lazy.PlacesUtils.endl);
    const plainText = representations
      .map(item => item.text)
      .filter(Boolean)
      .join(lazy.PlacesUtils.endl);
    if (htmlText) {
      flavors.set(lazy.PlacesUtils.TYPE_HTML, htmlText);
    }
    if (plainText) {
      flavors.set(lazy.PlacesUtils.TYPE_PLAINTEXT, plainText);
    }
    return flavors;
  }

  #clipboardRepresentation(item) {
    if (
      item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER &&
      !item.isPlaceContainer
    ) {
      const children = (item.children ?? []).map(child =>
        this.#clipboardRepresentation(child)
      );
      return {
        text: [item.title, ...children.map(child => child.text)]
          .filter(Boolean)
          .join(lazy.PlacesUtils.endl),
        html: `<dl><dt>${escapeHtmlEntities(item.title)}</dt><dd>${children.map(child => child.html).join("")}</dd></dl>`,
      };
    }
    if (
      item.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR ||
      item.isSeparator
    ) {
      return { text: "", html: "<hr>" };
    }
    const uri = item.url ?? item.uri;
    return uri
      ? {
          text: uri,
          html: `<a href="${escapeHtmlEntities(uri)}">${escapeHtmlEntities(item.title || uri)}</a>`,
        }
      : { text: "", html: "" };
  }

  #copyBookmarksToClipboard(bookmarks, action) {
    const items = this.getTransferItems(bookmarks);
    this.#setClipboard(this.getTransferData(items), action);
    this.cutGuids =
      action === "cut"
        ? new Set(items.map(item => item.bookmarkGuid))
        : new Set();
  }

  #setClipboard(flavors, action) {
    const xferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
      Ci.nsITransferable
    );
    xferable.init(null);
    function toISupports(str) {
      const s = Cc["@mozilla.org/supports-string;1"].createInstance(
        Ci.nsISupportsString
      );
      s.data = str;
      return s;
    }
    for (const [type, data] of flavors) {
      xferable.addDataFlavor(type);
      xferable.setTransferData(type, toISupports(data));
    }
    xferable.addDataFlavor(lazy.PlacesUtils.TYPE_X_MOZ_PLACE_ACTION);
    xferable.setTransferData(
      lazy.PlacesUtils.TYPE_X_MOZ_PLACE_ACTION,
      toISupports(action + "," + lazy.profileName)
    );
    const view = new WeakRef(this);
    const owner =
      action === "cut"
        ? {
            QueryInterface: ChromeUtils.generateQI(["nsIClipboardOwner"]),
            LosingOwnership() {
              const component = view.deref();
              if (component?.#clipboardOwner === owner) {
                component.#clipboardOwner = null;
                component.cutGuids = new Set();
              }
            },
          }
        : null;
    Services.clipboard.setData(
      xferable,
      owner,
      Ci.nsIClipboard.kGlobalClipboard
    );
    this.#clipboardOwner = owner;
  }

  #hasClipboardData() {
    return Services.clipboard.hasDataMatchingFlavors(
      [
        lazy.PlacesUtils.TYPE_X_MOZ_PLACE,
        lazy.PlacesUtils.TYPE_X_MOZ_URL,
        lazy.PlacesUtils.TYPE_PLAINTEXT,
      ],
      Ci.nsIClipboard.kGlobalClipboard
    );
  }

  #canCreateAt(node) {
    return (
      !this.searchQuery &&
      !!(
        node.targetFolderGuid ||
        (node.bookmarkGuid &&
          !node.isPlaceContainer &&
          !node.isTagContainer &&
          !node.tagName)
      )
    );
  }

  #canPasteAt(node) {
    return !!(
      node.queryTag ||
      node.tagName ||
      node.targetFolderGuid ||
      (node.bookmarkGuid && !node.isPlaceContainer && !node.isTagContainer)
    );
  }

  async #paste(target) {
    if (!this.#canPasteAt(target)) {
      return;
    }
    const viewSorted = this.sortKey !== "none";
    const tagName = target.tagName || target.queryTag;
    const guid = target.targetFolderGuid || target.bookmarkGuid;
    const fetchInfo = guid
      ? await lazy.PlacesUtils.bookmarks.fetch({ guid })
      : null;
    if (
      !tagName &&
      (!fetchInfo ||
        (target.isFolder &&
          fetchInfo.type !== lazy.PlacesUtils.bookmarks.TYPE_FOLDER))
    ) {
      return;
    }
    const clipboard = lazy.PlacesUIUtils.readBookmarkClipboard();
    if (!clipboard) {
      return;
    }
    const { validNodes, invalidNodes, isCut, snapshot } = clipboard;
    // When the target is a folder, paste inside it and append at the end.
    // Manual order inserts after the target; sorted views append to its parent.
    let insertionPoint;
    if (tagName) {
      insertionPoint = { isTag: true, tagName };
    } else if (target.isFolder) {
      insertionPoint = {
        guid: fetchInfo.guid,
        isTag: false,
        getIndex: async () => lazy.PlacesUtils.bookmarks.DEFAULT_INDEX,
      };
    } else {
      insertionPoint = {
        guid: fetchInfo.parentGuid,
        isTag: false,
        getIndex: async () =>
          viewSorted
            ? lazy.PlacesUtils.bookmarks.DEFAULT_INDEX
            : fetchInfo.index + 1,
      };
    }
    if (validNodes.length) {
      await lazy.PlacesUIUtils.handleTransferItems(
        validNodes,
        insertionPoint,
        !isCut,
        null
      );
      if (isCut && !tagName && snapshot.valid) {
        lazy.PlacesUIUtils.clearBookmarkClipboard();
      }
    }
    if (invalidNodes.length) {
      lazy.PlacesUIUtils.showBookmarkPasteErrors(invalidNodes, this.topWindow);
    }
  }

  #onFolderToggle(e) {
    const { guid, open: isOpen } = e.detail;
    if (isOpen) {
      this.#expandedFolderGuids.add(guid);
    } else {
      this.#expandedFolderGuids.delete(guid);
    }
    this.documentGlobal.history.replaceState(
      { bookmarksExpandedFolders: [...this.#expandedFolderGuids] },
      ""
    );
  }

  async onSearchQuery(e) {
    this.searchQuery = e.detail.query;
    if (this.searchQuery) {
      Glean.browserUiInteraction.firefoxviewBookmarks.search.add(1);
    }
    this.treeView.resetActiveNode();
    await this.#refreshSearch();
  }

  async #refreshSearch() {
    const revision = ++this.#searchRevision;
    if (!this.searchQuery) {
      this.searchResults = [];
      return;
    }
    const query = lazy.PlacesUtils.history.getNewQuery();
    query.searchTerms = this.searchQuery;
    query.setParents(lazy.PlacesUtils.bookmarks.userContentRoots);
    const options = lazy.PlacesUtils.history.getNewQueryOptions();
    options.queryType = options.QUERY_TYPE_BOOKMARKS;
    options.excludeQueries = true;
    const matches = await this.#runPlaceQueryAsync(query, options, new Set());
    if (revision !== this.#searchRevision) {
      return;
    }
    const guids = new Set(matches.map(node => node.guid));
    const results = [];
    const collect = node => {
      for (const child of node.children ?? []) {
        if (child.isPlaceContainer) {
          continue;
        }
        if (child.children) {
          collect(child);
        } else if (guids.has(child.guid)) {
          results.push(child);
        }
      }
    };
    collect(this.bookmarks);
    this.searchResults = this.#sortItems(results);
  }

  #sortItems(items) {
    if (this.sortKey === "none") {
      return items;
    }
    const collator = new Intl.Collator(undefined, {
      sensitivity: "base",
      numeric: true,
    });
    return [...items].sort((a, b) => {
      const key = this.sortKey;
      let result;
      if (key === "url") {
        result =
          ((a.url || a.uri || "") > (b.url || b.uri || "")) -
          ((a.url || a.uri || "") < (b.url || b.uri || ""));
      } else if (key === "title" || key === "tags") {
        result = collator.compare(a[key] || "", b[key] || "");
      } else {
        result = (a[key] || 0) - (b[key] || 0);
      }
      result ||=
        collator.compare(a.title || "", b.title || "") ||
        (a.index || 0) - (b.index || 0) ||
        a.guid.localeCompare(b.guid);
      return this.sortDescending ? -result : result;
    });
  }

  async #setSort(key, descending) {
    this.sortKey = key;
    this.sortDescending = descending;
    this.columns.saveSort(key, descending);
    this.treeView.resetSelection();
    await this.#onPlacesEvents();
  }

  onChangeSortKey(event) {
    const key = event.target.value;
    return this.#setSort(key, DATE_FIELDS.has(key) || key === "visitCount");
  }

  onChangeSortDirection(event) {
    return this.#setSort(this.sortKey, event.target.value === "descending");
  }

  async getBookmarksList() {
    const tree = await lazy.PlacesUtils.promiseBookmarksTree("root________", {
      includeHistory: true,
    });
    const { bookmarks } = lazy.PlacesUtils;
    const guidToL10nId = {
      [bookmarks.menuGuid]: "firefoxview-bookmarks-folder-menu",
      [bookmarks.toolbarGuid]: "firefoxview-bookmarks-folder-toolbar",
      [bookmarks.unfiledGuid]: "firefoxview-bookmarks-folder-other",
      [bookmarks.mobileGuid]: "firefoxview-bookmarks-folder-mobile",
    };
    await this.#normalizeBookmarkNode(tree, guidToL10nId);
    const sortChildren = node => {
      node.children?.forEach(sortChildren);
      if (node.children && node.guid !== bookmarks.rootGuid) {
        node.children = this.#sortItems(node.children);
      }
    };
    sortChildren(tree);
    tree.children?.sort((a, b) => {
      if (a.guid === bookmarks.toolbarGuid) {
        return -1;
      }
      if (b.guid === bookmarks.toolbarGuid) {
        return 1;
      }
      return 0;
    });
    return tree;
  }

  async #normalizeBookmarkNode(node, guidToL10nId, ancestorKeys = new Set()) {
    if (!Object.hasOwn(node, "bookmarkGuid")) {
      node.bookmarkGuid = node.guid;
    }
    if (node.uri) {
      node.url = node.uri;
      node.icon = this.#bookmarkIcon(node.url, node.iconUri);
    }
    if (node.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER) {
      node.children ??= [];
    } else if (
      node.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE &&
      node.uri?.startsWith("place:")
    ) {
      await this.#expandPlaceQuery(node, ancestorKeys);
    }
    const l10nId = guidToL10nId?.[node.guid];
    if (l10nId) {
      const [msg] = bookmarkFolderLocalization.formatMessagesSync([
        { id: l10nId },
      ]);
      node.title = msg.value;
    }
    const childKeys = new Set(ancestorKeys).add(node.guid);
    await Promise.allSettled(
      (node.children ?? []).map(child =>
        this.#normalizeBookmarkNode(child, guidToL10nId, childKeys)
      )
    );
    if (node.children) {
      node.visitCount = 0;
      for (const child of node.children) {
        node.visitCount += child.visitCount || 0;
        node.lastVisitTime = Math.max(
          node.lastVisitTime || 0,
          child.lastVisitTime || 0
        );
      }
    }
  }

  async #expandPlaceQuery(node, ancestorKeys = new Set()) {
    const queryRef = {};
    const optionsRef = {};
    try {
      lazy.PlacesUtils.history.queryStringToQuery(
        node.uri,
        queryRef,
        optionsRef
      );
    } catch (e) {
      return;
    }
    node.type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER;
    node.isPlaceContainer = true;
    node.isTagsRoot =
      optionsRef.value.resultType ===
      Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT;
    const targetGuid = this.#simpleFolderTargetGuid(
      queryRef.value,
      optionsRef.value
    );
    node.targetFolderGuid = targetGuid;
    node.queryTag =
      queryRef.value.tags?.length === 1 && !queryRef.value.tagsAreNot
        ? queryRef.value.tags[0]
        : null;
    node.isTagContainer =
      !targetGuid &&
      (optionsRef.value.resultType ===
        Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT ||
        queryRef.value.tags?.length === 1);
    node.children = [];
    if (
      ancestorKeys.has(node.uri) ||
      (targetGuid && ancestorKeys.has(targetGuid))
    ) {
      return;
    }
    const childKeys = new Set(ancestorKeys).add(node.uri);
    if (targetGuid) {
      childKeys.add(targetGuid);
    }
    try {
      node.children = await this.#runPlaceQueryAsync(
        queryRef.value,
        optionsRef.value,
        childKeys
      );
    } catch (e) {
      node.children = [];
    }
  }

  /**
   * Run a place: query off the main thread and build child nodes from the flat
   * result rows, recursing into nested query/folder containers.
   *
   * @param {nsINavHistoryQuery} query
   * @param {nsINavHistoryQueryOptions} options
   * @param {Set<string>} ancestorKeys
   *   Guids (or uris, for keyless rows) of ancestor containers, used to break
   *   query loops.
   * @returns {Promise<object[]>}
   */
  #runPlaceQueryAsync(query, options, ancestorKeys) {
    if (this.#simpleFolderTargetGuid(query, options)) {
      return this.#runFolderQueryAsync(query, options, ancestorKeys);
    }
    return new Promise((resolve, reject) => {
      const entries = [];
      lazy.PlacesUtils.history.asyncExecuteLegacyQuery(query, options, {
        handleResult: resultSet => {
          for (let row; (row = resultSet.getNextRow()); ) {
            const entry = this.#convertPlaceRow(row, options, ancestorKeys);
            if (entry) {
              if (
                !entry.recurse &&
                query.tags?.length === 1 &&
                !query.tagsAreNot
              ) {
                entry.node.tagName = query.tags[0];
              }
              entries.push(entry);
            }
          }
        },
        handleError: error => {
          reject(
            new Error(
              `Async place query error (${error.result}): ${error.message}`
            )
          );
        },
        handleCompletion: () => resolve(entries),
      });
    }).then(async entries => {
      // Recurse only after each level's rows are drained, so the storage
      // callbacks never block on a nested async query.
      await Promise.all(
        entries
          .filter(entry => entry.recurse)
          .map(async entry => {
            entry.node.children = await this.#runPlaceQueryAsync(
              entry.recurse.query,
              entry.recurse.options,
              entry.recurse.ancestorKeys
            );
          })
      );
      return entries.map(entry => entry.node);
    });
  }

  async #runFolderQueryAsync(query, options, ancestorKeys) {
    const folderOptions = options.clone();
    folderOptions.asyncEnabled = true;
    const result = lazy.PlacesUtils.history.executeQuery(query, folderOptions);
    const root = result.root;
    let observer;
    let children;
    try {
      await new Promise((resolve, reject) => {
        observer = {
          containerStateChanged(container, oldState, newState) {
            if (container !== root) {
              return;
            }
            if (newState === Ci.nsINavHistoryContainerResultNode.STATE_OPENED) {
              resolve();
            } else if (
              newState === Ci.nsINavHistoryContainerResultNode.STATE_CLOSED
            ) {
              reject(new Error("Bookmark folder query closed before opening"));
            }
          },
          invalidateContainer() {},
          QueryInterface: ChromeUtils.generateQI([
            "nsINavHistoryResultObserver",
          ]),
        };
        result.addObserver(observer, false);
        root.containerOpen = true;
      });
      children = Array.from({ length: root.childCount }, (_, index) => {
        const child = root.getChild(index);
        const isFolder =
          child.type === Ci.nsINavHistoryResultNode.RESULT_TYPE_FOLDER;
        let type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE;
        if (isFolder) {
          type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER;
        } else if (lazy.PlacesUtils.nodeIsSeparator(child)) {
          type = lazy.PlacesUtils.TYPE_X_MOZ_PLACE_SEPARATOR;
        }
        return {
          guid: child.bookmarkGuid,
          bookmarkGuid: child.bookmarkGuid,
          title: child.title,
          dateAdded: child.dateAdded,
          lastModified: child.lastModified,
          tags: child.tags || "",
          visitCount: child.accessCount,
          lastVisitTime: child.time,
          uri: isFolder ? null : child.uri,
          type,
          ...(isFolder ? { children: [] } : {}),
        };
      });
    } finally {
      if (observer) {
        result.removeObserver(observer);
      }
      root.containerOpen = false;
    }
    await Promise.all(
      children.map(async child => {
        if (child.type === lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER) {
          if (!ancestorKeys.has(child.guid)) {
            const childQuery = lazy.PlacesUtils.history.getNewQuery();
            childQuery.setParents([child.guid]);
            child.children = await this.#runFolderQueryAsync(
              childQuery,
              options,
              new Set(ancestorKeys).add(child.guid)
            );
          }
        } else if (child.uri?.startsWith("place:")) {
          await this.#expandPlaceQuery(child, ancestorKeys);
        }
      })
    );
    return children;
  }

  /**
   * Convert a flat asyncExecuteLegacyQuery result row into a bookmark tree
   * node, classifying place: children as leaf URIs or as containers to recurse
   * into (queries, folders, and folder shortcuts).
   *
   * @param {mozIStorageRow} row
   * @param {nsINavHistoryQueryOptions} parentOptions
   *   Options of the query that produced this row, used to detect tag
   *   containers under a tags-root query.
   * @param {Set<string>} ancestorKeys
   * @returns {?{node: object, recurse: ?object}}
   */
  #convertPlaceRow(row, parentOptions, ancestorKeys) {
    // Column indices match the SELECT in nsNavHistory::ConstructQueryString
    // (the kGetInfoIndex_* constants in nsNavHistory.cpp): 1 = URL, 2 = title,
    // 14 = page guid. Bookmark queries append further columns, with the
    // bookmark guid (b.guid) at 18; it's null for history queries, so fall
    // back to the page guid to mirror the old bookmarkGuid || pageGuid.
    const url = row.getResultByIndex(1);
    const title = row.getResultByIndex(2);
    const bookmarkGuid = row.getResultByIndex(18);
    const guid = bookmarkGuid || row.getResultByIndex(14);
    const metadata = {
      visitCount: Number(row.getResultByIndex(4) || 0),
      lastVisitTime: Number(row.getResultByIndex(5) || 0),
      dateAdded: Number(row.getResultByIndex(8) || 0),
      lastModified: Number(row.getResultByIndex(9) || 0),
      tags: row.getResultByIndex(11) || "",
    };

    if (!url?.startsWith("place:")) {
      return {
        node: {
          ...metadata,
          title,
          uri: url,
          guid,
          bookmarkGuid,
          type: lazy.PlacesUtils.TYPE_X_MOZ_PLACE,
          isPlaceChild: true,
        },
        recurse: null,
      };
    }

    const queryRef = {};
    const optionsRef = {};
    try {
      lazy.PlacesUtils.history.queryStringToQuery(url, queryRef, optionsRef);
    } catch (e) {
      // Unparseable nested query: surface it as an empty, read-only container
      // rather than dropping it. Keeping it a container (with children already
      // set) means normalizeBookmarkNode won't try to expand it again.
      return {
        node: {
          ...metadata,
          title,
          uri: url,
          guid: guid || url,
          bookmarkGuid,
          type: lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER,
          isPlaceContainer: true,
          isPlaceChild: true,
          children: [],
        },
        recurse: null,
      };
    }

    const targetGuid = this.#simpleFolderTargetGuid(
      queryRef.value,
      optionsRef.value
    );
    const isTagContainer =
      !targetGuid &&
      (parentOptions.resultType ===
        Ci.nsINavHistoryQueryOptions.RESULTS_AS_TAGS_ROOT ||
        queryRef.value.tags?.length === 1);
    const key = guid || url;
    const node = {
      ...metadata,
      title,
      uri: url,
      guid: key,
      bookmarkGuid,
      targetFolderGuid: targetGuid,
      queryTag:
        queryRef.value.tags?.length === 1 && !queryRef.value.tagsAreNot
          ? queryRef.value.tags[0]
          : null,
      type: lazy.PlacesUtils.TYPE_X_MOZ_PLACE_CONTAINER,
      isPlaceContainer: true,
      isPlaceChild: true,
      isTagContainer,
    };
    // Guard against query results or folder shortcuts that loop back into an ancestor.
    if (
      ancestorKeys.has(key) ||
      ancestorKeys.has(url) ||
      (targetGuid && ancestorKeys.has(targetGuid))
    ) {
      node.children = [];
      return { node, recurse: null };
    }
    const nextKeys = new Set(ancestorKeys).add(key).add(url);
    if (targetGuid) {
      nextKeys.add(targetGuid);
    }
    return {
      node,
      recurse: {
        query: queryRef.value,
        options: optionsRef.value,
        ancestorKeys: nextKeys,
      },
    };
  }

  /**
   * Return the concrete target folder guid of a simple bookmarks folder query
   * (or folder shortcut), or null if it isn't one. Mirrors
   * GetSimpleBookmarksQueryParent in nsNavHistory.cpp; the flat result rows
   * don't carry the node type, so this is derived from the query parameters.
   *
   * @param {nsINavHistoryQuery} query
   * @param {nsINavHistoryQueryOptions} options
   * @returns {?string}
   */
  #simpleFolderTargetGuid(query, options) {
    if (query.parentCount !== 1) {
      return null;
    }
    if (
      query.hasBeginTime ||
      query.hasEndTime ||
      query.hasDomain ||
      query.hasUri ||
      query.hasSearchTerms ||
      query.tags?.length > 0 ||
      options.maxResults > 0
    ) {
      return null;
    }
    const parentGuid = query.getParents()[0];
    return lazy.PlacesUtils.isValidGuid(parentGuid) ? parentGuid : null;
  }

  #searchResultsTemplate() {
    return html`
      <h3
        data-l10n-id="firefoxview-search-results-header"
        data-l10n-args=${JSON.stringify({
          query: escapeHtmlEntities(this.searchQuery),
        })}
      ></h3>
      <span
        data-l10n-id="firefoxview-search-results-count"
        data-l10n-args=${JSON.stringify({ count: this.searchResults.length })}
      ></span>
      <bookmark-list
        style=${styleMap({ minInlineSize: `${this.columns.inlineSize}px` })}
        maxTabsLength="-1"
        secondaryActionClass="delete-button"
        .tabItems=${this.searchResults}
        .cutGuids=${this.cutGuids}
        .managementColumns=${this.columns.visibleColumns}
        .viewSorted=${this.sortKey !== "none"}
        @fxview-tab-list-primary-action=${this.onPrimaryAction}
        @fxview-tab-list-secondary-action=${this.onSecondaryAction}
        @fxview-tab-list-middleclick-action=${this.onPrimaryAction}
      ></bookmark-list>
    `;
  }

  #detailsTemplate() {
    const selected = this.treeView.getSelectedTabItems();
    const item =
      selected.length === 1 && this.#metadataByGuid.get(selected[0].guid);
    return html`<details class="bookmarks-details">
      <summary data-l10n-id="firefoxview-bookmarks-details"></summary>
      ${item
        ? html`<dl>
            ${METADATA_FIELDS.map(
              ([field, label]) =>
                html`<dt data-l10n-id=${label}></dt>
                  <dd data-field=${field}>
                    ${managementValueTemplate(item, field)}
                  </dd>`
            )}
          </dl>`
        : html`<p data-l10n-id="firefoxview-bookmarks-details-select"></p>`}
    </details>`;
  }

  render() {
    return html`
      ${this.stylesheet()}
      <div class="bookmarks-panel">
        <div class="bookmarks-toolbar">
          <moz-input-search
            data-l10n-id="firefoxview-search-text-box-bookmarks"
            data-l10n-attrs="placeholder"
            @MozInputSearch:search=${this.onSearchQuery}
          ></moz-input-search>
          <div class="bookmarks-sort-options">
            <label
              for="bookmarks-sort-key"
              data-l10n-id="firefoxview-bookmarks-sort-view"
            ></label>
            <select id="bookmarks-sort-key" @change=${this.onChangeSortKey}>
              <option
                value="none"
                ?selected=${this.sortKey === "none"}
                data-l10n-id="firefoxview-bookmarks-sort-manual"
              ></option>
              ${METADATA_FIELDS.map(
                ([value, label]) =>
                  html`<option
                    .value=${value}
                    ?selected=${this.sortKey === value}
                    data-l10n-id=${label}
                  ></option>`
              )}
            </select>
            <label
              for="bookmarks-sort-direction"
              data-l10n-id="firefoxview-sort-direction"
              ?hidden=${this.sortKey === "none"}
            ></label>
            <select
              id="bookmarks-sort-direction"
              @change=${this.onChangeSortDirection}
              ?hidden=${this.sortKey === "none"}
            >
              <option
                value="ascending"
                ?selected=${!this.sortDescending}
                data-l10n-id="firefoxview-sort-ascending"
              ></option>
              <option
                value="descending"
                ?selected=${this.sortDescending}
                data-l10n-id="firefoxview-sort-descending"
              ></option>
            </select>
          </div>
          <bookmarks-file-menu></bookmarks-file-menu>
        </div>
        ${this.columns.optionsTemplate()} ${this.#detailsTemplate()}
        <div
          class="bookmarks-scrollable-content"
          tabindex="-1"
          @keydown=${this.#onEditKeydown}
        >
          ${this.columns.headerTemplate(this.sortKey, this.sortDescending)}
          ${when(
            this.searchQuery,
            () => this.#searchResultsTemplate(),
            () =>
              html`<bookmark-list
                style=${styleMap({
                  minInlineSize: `${this.columns.inlineSize}px`,
                })}
                maxTabsLength="-1"
                secondaryActionClass="delete-button"
                .tabItems=${this.bookmarks.children?.filter(
                  b =>
                    b.children &&
                    (b.children.length ||
                      b.guid !== lazy.PlacesUtils.bookmarks.mobileGuid)
                ) ?? []}
                .expandedFolderGuids=${this.#expandedFolderGuids}
                .cutGuids=${this.cutGuids}
                .managementColumns=${this.columns.visibleColumns}
                .viewSorted=${this.sortKey !== "none"}
                @fxview-tab-list-primary-action=${this.onPrimaryAction}
                @fxview-tab-list-secondary-action=${this.onSecondaryAction}
                @fxview-tab-list-middleclick-action=${this.onPrimaryAction}
                @folder-toggle=${this.#onFolderToggle}
                @bookmark-folder-middleclick=${({ detail }) =>
                  this.#openBookmarks([detail])}
              ></bookmark-list>`
          )}
        </div>
      </div>
    `;
  }
}

customElements.define("bookmarks-tree", BookmarksTree);
