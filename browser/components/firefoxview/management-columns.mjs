/* This Source Code Form is subject to the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html, styleMap } from "chrome://global/content/vendor/lit.all.mjs";

const STORE_URI = "about:firefoxview";
const CHANGE_TOPIC = "firefoxview-management-columns-changed";
const DATE_FIELDS = new Set(["lastVisitTime", "dateAdded", "lastModified"]);

export const BOOKMARK_COLUMNS = [
  ["title", "name", 320, true],
  ["tags", "tags", 160, true],
  ["url", "url", 320, true],
  ["lastVisitTime", "last-visit", 200, false],
  ["visitCount", "visit-count", 120, false],
  ["dateAdded", "added", 200, false],
  ["lastModified", "modified", 200, false],
].map(([field, label, width, visible]) => ({
  field,
  label: `firefoxview-management-field-${label}`,
  width,
  visible,
}));

export const HISTORY_COLUMNS = BOOKMARK_COLUMNS.filter(
  column => !["dateAdded", "lastModified"].includes(column.field)
);

export function managementColumnWidths(columns) {
  return columns.map(column => `${column.width}px`).join(" ");
}

export function managementValueTemplate(item, field) {
  let value = field === "url" ? item.url || item.uri : item[field];
  if (field === "lastVisitTime") {
    value ??= item.date?.getTime() * 1000;
  }
  if (field === "lastVisitTime" && item.children) {
    value = 0;
  }
  if (DATE_FIELDS.has(field) && value > 0) {
    return html`<time
      data-l10n-id="firefoxview-management-field-time"
      data-l10n-args=${JSON.stringify({ time: value / 1000 })}
    ></time>`;
  }
  if (
    !DATE_FIELDS.has(field) &&
    value !== undefined &&
    value !== null &&
    value !== ""
  ) {
    return value;
  }
  return html`<span data-l10n-id="firefoxview-management-field-empty"></span>`;
}

export function managementCellTemplate(column, item, titleContent) {
  return html`<span
    class=${`management-cell${column.field === "title" ? " management-name" : ""}`}
    data-field=${column.field}
  >
    <span class="management-field-label" data-l10n-id=${column.label}></span>
    ${column.field === "title"
      ? titleContent
      : html`<span
          class="management-cell-value"
          dir=${column.field === "url" ? "ltr" : "auto"}
          >${managementValueTemplate(item, column.field)}</span
        >`}
  </span>`;
}

export class ManagementColumns {
  QueryInterface = ChromeUtils.generateQI(["nsIObserver"]);
  #host;
  #id;
  #definitions;
  #sortKeys;
  #sort = null;
  #onSort;

  constructor(host, { id, definitions, sortKeys, onSort }) {
    this.#host = host;
    this.#id = id;
    this.#definitions = definitions;
    this.#sortKeys = new Set(sortKeys);
    this.#onSort = onSort;
    this.columns = this.#readColumns();
    this.#sort = this.#readSort();
    host.addController(this);
  }

  hostConnected() {
    Services.obs.addObserver(this, CHANGE_TOPIC);
    this.observe(null, CHANGE_TOPIC, this.#id);
  }

  hostDisconnected() {
    Services.obs.removeObserver(this, CHANGE_TOPIC);
  }

  observe(subject, topic, id) {
    if (id !== this.#id) {
      return;
    }
    const columns = this.#readColumns();
    if (JSON.stringify(columns) !== JSON.stringify(this.columns)) {
      this.columns = columns;
      this.#host.requestUpdate();
    }
    const sort = this.#readSort();
    if (sort && JSON.stringify(sort) !== JSON.stringify(this.#sort)) {
      this.#sort = sort;
      this.#onSort(sort.key, sort.descending, false);
    }
  }

  get sort() {
    return this.#sort;
  }

  get visibleColumns() {
    return this.columns.filter(column => column.visible);
  }

  get inlineSize() {
    return this.visibleColumns.reduce(
      (size, column) => size + column.width,
      40
    );
  }

  #read(attribute) {
    try {
      return JSON.parse(
        Services.xulStore.getValue(STORE_URI, this.#id, attribute)
      );
    } catch (e) {
      return null;
    }
  }

  #readColumns() {
    const saved = this.#read("columns");
    const remaining = new Map(
      this.#definitions.map(column => [column.field, column])
    );
    const columns = [];
    for (const value of Array.isArray(saved) ? saved : []) {
      if (!value || !remaining.has(value.field)) {
        continue;
      }
      const column = { ...remaining.get(value.field) };
      if (Number.isFinite(value.width)) {
        column.width = Math.max(80, Math.min(2400, Math.round(value.width)));
      }
      if (typeof value.visible === "boolean" && column.field !== "title") {
        column.visible = value.visible;
      }
      columns.push(column);
      remaining.delete(column.field);
    }
    return [
      ...columns,
      ...Array.from(remaining.values(), column => ({ ...column })),
    ];
  }

  #readSort() {
    const sort = this.#read("sort");
    return sort &&
      this.#sortKeys.has(sort.key) &&
      typeof sort.descending === "boolean"
      ? { key: sort.key, descending: sort.descending }
      : null;
  }

  #write(attribute, value) {
    if (attribute === "columns") {
      value = value.map(({ field, width, visible }) => ({
        field,
        width,
        visible,
      }));
    }
    Services.xulStore.setValue(
      STORE_URI,
      this.#id,
      attribute,
      JSON.stringify(value)
    );
    Services.obs.notifyObservers(null, CHANGE_TOPIC, this.#id);
    this.#host.requestUpdate();
  }

  saveSort(key, descending) {
    if (!this.#sortKeys.has(key)) {
      return;
    }
    const sort = { key, descending: !!descending };
    if (JSON.stringify(sort) !== JSON.stringify(this.#sort)) {
      this.#sort = sort;
      this.#write("sort", sort);
    }
  }

  setVisible(field, visible) {
    this.columns = this.columns.map(column =>
      column.field === field && field !== "title"
        ? { ...column, visible: !!visible }
        : column
    );
    this.#write("columns", this.columns);
  }

  setWidth(field, width) {
    if (!Number.isFinite(width)) {
      return;
    }
    width = Math.max(80, Math.min(2400, Math.round(width)));
    this.columns = this.columns.map(column =>
      column.field === field ? { ...column, width } : column
    );
    this.#write("columns", this.columns);
  }

  moveColumn(field, direction) {
    if (direction !== -1 && direction !== 1) {
      return;
    }
    const index = this.columns.findIndex(column => column.field === field);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= this.columns.length) {
      return;
    }
    const columns = [...this.columns];
    [columns[index], columns[destination]] = [
      columns[destination],
      columns[index],
    ];
    this.columns = columns;
    this.#write("columns", columns);
  }

  optionsTemplate() {
    return html`<details class="management-column-options">
      <summary data-l10n-id="firefoxview-management-columns"></summary>
      ${this.columns.map(
        (column, index) =>
          html`<fieldset data-column=${column.field}>
            <legend data-l10n-id=${column.label}></legend>
            <label>
              <input
                type="checkbox"
                ?checked=${column.visible}
                ?disabled=${column.field === "title"}
                @change=${event =>
                  this.setVisible(column.field, event.target.checked)}
              />
              <span data-l10n-id="firefoxview-management-column-show"></span>
            </label>
            <label>
              <span data-l10n-id="firefoxview-management-column-width"></span>
              <input
                type="number"
                min="80"
                max="2400"
                step="8"
                .value=${String(column.width)}
                @change=${event =>
                  this.setWidth(column.field, Number(event.target.value))}
              />
            </label>
            <button
              type="button"
              ?disabled=${index === 0}
              data-l10n-id="firefoxview-management-column-earlier"
              @click=${() => this.#moveAndFocus(column.field, -1)}
            ></button>
            <button
              type="button"
              ?disabled=${index === this.columns.length - 1}
              data-l10n-id="firefoxview-management-column-later"
              @click=${() => this.#moveAndFocus(column.field, 1)}
            ></button>
          </fieldset>`
      )}
    </details>`;
  }

  async #moveAndFocus(field, direction) {
    this.moveColumn(field, direction);
    await this.#host.updateComplete;
    const controls = this.#host.shadowRoot.querySelector(
      `[data-column="${field}"]`
    );
    const button = controls?.querySelector(
      direction < 0 ? "button:first-of-type" : "button:last-of-type"
    );
    (button && !button.disabled
      ? button
      : controls?.querySelector('input[type="number"]')
    )?.focus();
  }

  headerTemplate(key, descending) {
    return html`<div
      class="management-column-headings"
      role="group"
      data-l10n-id="firefoxview-management-column-headings"
      style=${styleMap({
        gridTemplateColumns: managementColumnWidths(this.visibleColumns),
        minInlineSize: `${this.inlineSize}px`,
      })}
    >
      ${this.visibleColumns.map(
        column =>
          html`<button
            type="button"
            data-sort-field=${column.field}
            aria-pressed=${key === column.field}
            @click=${() =>
              this.#onSort(
                column.field,
                key === column.field
                  ? !descending
                  : DATE_FIELDS.has(column.field) ||
                      column.field === "visitCount",
                true
              )}
          >
            <span data-l10n-id=${column.label}></span>
            ${key === column.field
              ? html`<span aria-hidden="true">${descending ? "↓" : "↑"}</span
                  ><span
                    class="management-sort-direction"
                    data-l10n-id=${descending
                      ? "firefoxview-sort-descending"
                      : "firefoxview-sort-ascending"}
                  ></span>`
              : ""}
          </button>`
      )}
    </div>`;
  }
}
