/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html } from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://global/content/elements/moz-button.mjs";
// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://global/content/elements/panel-list.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BookmarkHTMLUtils: "resource://gre/modules/BookmarkHTMLUtils.sys.mjs",
  BookmarkJSONUtils: "resource://gre/modules/BookmarkJSONUtils.sys.mjs",
  DownloadUtils: "resource://gre/modules/DownloadUtils.sys.mjs",
  MigrationUtils:
    "moz-src:///browser/components/migration/MigrationUtils.sys.mjs",
  PlacesBackups: "resource://gre/modules/PlacesBackups.sys.mjs",
  PlacesUIUtils: "moz-src:///browser/components/places/PlacesUIUtils.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

const localization = new Localization(["browser/firefoxView.ftl"], true);
const JSON_FILTER = "*.json;*.jsonlz4";

export class BookmarksFileMenu extends MozLitElement {
  static properties = {
    backups: { state: true },
    busy: { state: true },
  };

  constructor() {
    super();
    this.backups = [];
    this.busy = false;
  }

  get topWindow() {
    return this.documentGlobal.browsingContext.topChromeWindow;
  }

  async refreshBackups(event) {
    if (event.target.id !== "bookmarks-file-menu") {
      return;
    }
    const backups = [];
    const files = await lazy.PlacesBackups.getBackupFiles().catch(error => {
      console.error(error);
      return [];
    });
    for (const path of files) {
      try {
        const { size } = await IOUtils.stat(path);
        const fileSize = lazy.PlacesUtils.getFormattedString(
          "backupFileSizeText",
          lazy.DownloadUtils.convertByteUnits(size)
        );
        const count = Number(lazy.PlacesBackups.getBookmarkCountForFile(path));
        const itemCount = count
          ? localization.formatValueSync("firefoxview-bookmarks-backup-count", {
              count,
            })
          : "";
        const date = new Services.intl.DateTimeFormat(undefined, {
          dateStyle: "long",
        }).format(lazy.PlacesBackups.getDateForFile(path));
        backups.push({
          path,
          label: `${date} (${fileSize}${itemCount ? ` - ${itemCount}` : ""})`,
        });
      } catch (error) {
        console.error(error);
      }
    }
    this.backups = backups;
  }

  async pickFile(mode, title, json = false) {
    const picker = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker
    );
    picker.init(
      this.topWindow.browsingContext,
      lazy.PlacesUIUtils.promptLocalization.formatValueSync(title),
      mode
    );
    if (json) {
      picker.appendFilter(
        lazy.PlacesUIUtils.promptLocalization.formatValueSync(
          "places-bookmarks-restore-filter-name"
        ),
        JSON_FILTER
      );
      picker.appendFilters(Ci.nsIFilePicker.filterAll);
      picker.displayDirectory = Services.dirsvc.get("Desk", Ci.nsIFile);
      picker.defaultString = lazy.PlacesBackups.getFilenameForDate();
      picker.defaultExtension = "json";
    } else {
      picker.appendFilters(Ci.nsIFilePicker.filterHTML);
      picker.defaultString = "bookmarks.html";
    }
    const result = await new Promise(resolve => picker.open(resolve));
    return result === Ci.nsIFilePicker.returnCancel ? null : picker.file;
  }

  showError(message) {
    const [title, text] =
      lazy.PlacesUIUtils.promptLocalization.formatValuesSync([
        "places-error-title",
        message,
      ]);
    Services.prompt.alert(this.topWindow, title, text);
  }

  async restoreFromFile(path) {
    if (!/\.(json|jsonlz4)$/i.test(path)) {
      this.showError("places-bookmarks-restore-format-error");
      return;
    }
    const [title, message] =
      lazy.PlacesUIUtils.promptLocalization.formatValuesSync([
        "places-bookmarks-restore-alert-title",
        "places-bookmarks-restore-alert",
      ]);
    if (!Services.prompt.confirm(this.topWindow, title, message)) {
      return;
    }
    try {
      await lazy.BookmarkJSONUtils.importFromFile(path, { replace: true });
    } catch (error) {
      console.error(error);
      this.showError("places-bookmarks-restore-parse-error");
    }
  }

  async runCommand(command, path) {
    if (this.busy) {
      return;
    }
    this.busy = true;
    try {
      let file;
      switch (command) {
        case "backup":
          file = await this.pickFile(
            Ci.nsIFilePicker.modeSave,
            "places-bookmarks-backup-title",
            true
          );
          if (file) {
            await lazy.PlacesBackups.saveBookmarksToJSONFile(file.path);
          }
          break;
        case "restore":
          file = path
            ? null
            : await this.pickFile(
                Ci.nsIFilePicker.modeOpen,
                "places-bookmarks-restore-title",
                true
              );
          if (path || file) {
            await this.restoreFromFile(path || file.path);
          }
          break;
        case "import":
          file = await this.pickFile(
            Ci.nsIFilePicker.modeOpen,
            "places-bookmarks-import"
          );
          if (file) {
            await lazy.BookmarkHTMLUtils.importFromURL(
              Services.io.newFileURI(file).spec
            );
          }
          break;
        case "export":
          file = await this.pickFile(
            Ci.nsIFilePicker.modeSave,
            "places-bookmarks-export"
          );
          if (file) {
            await lazy.BookmarkHTMLUtils.exportToFile(file.path);
          }
          break;
        case "migrate":
          if (Services.policies.isAllowed("profileImport")) {
            lazy.MigrationUtils.showMigrationWizard(this.topWindow, {
              entrypoint: lazy.MigrationUtils.MIGRATION_ENTRYPOINTS.PLACES,
            });
          }
          break;
      }
    } catch (error) {
      console.error(error);
      this.showError("places-bookmarks-file-error");
    } finally {
      this.busy = false;
    }
  }

  render() {
    return html`
      <moz-button
        menuId="bookmarks-file-menu"
        data-l10n-id="firefoxview-bookmarks-file-menu"
        ?disabled=${this.busy}
      ></moz-button>
      <panel-list id="bookmarks-file-menu" @shown=${this.refreshBackups}>
        <panel-item
          id="backup-bookmarks"
          data-l10n-id="firefoxview-bookmarks-backup"
          @click=${() => this.runCommand("backup")}
        ></panel-item>
        <panel-item
          submenu="restore-bookmarks-menu"
          data-l10n-id="firefoxview-bookmarks-restore"
        >
          <panel-list id="restore-bookmarks-menu" slot="submenu">
            ${this.backups.map(
              backup =>
                html`<panel-item
                  @click=${() => this.runCommand("restore", backup.path)}
                  >${backup.label}</panel-item
                >`
            )}
            <panel-item
              id="restore-bookmarks-file"
              data-l10n-id="firefoxview-bookmarks-restore-file"
              @click=${() => this.runCommand("restore")}
            ></panel-item>
          </panel-list>
        </panel-item>
        <panel-item
          id="import-bookmarks"
          data-l10n-id="firefoxview-bookmarks-import"
          @click=${() => this.runCommand("import")}
        ></panel-item>
        <panel-item
          id="export-bookmarks"
          data-l10n-id="firefoxview-bookmarks-export"
          @click=${() => this.runCommand("export")}
        ></panel-item>
        <panel-item
          id="import-browser-data"
          data-l10n-id="firefoxview-bookmarks-import-browser"
          ?disabled=${!Services.policies.isAllowed("profileImport")}
          @click=${() => this.runCommand("migrate")}
        ></panel-item>
      </panel-list>
    `;
  }
}

customElements.define("bookmarks-file-menu", BookmarksFileMenu);
