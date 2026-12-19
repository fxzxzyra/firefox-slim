/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// This item shows image, label & secondary.
// Once selected it will send fillMessageName with fillMessageData
// to the parent actor and response will be used to fill into the field.
export class GenericAutocompleteItem {
  comment = "";
  style = "generic";
  value = "";

  constructor(image, label, secondary, fillMessageName, fillMessageData) {
    this.image = image;
    this.label = label;
    this.comment = JSON.stringify({
      secondary,
      fillMessageName,
      fillMessageData,
    });
  }
}

/**
 * Adapts an external autocomplete descriptor for use in an autocomplete
 * result by converting it into a GenericAutocompleteItem.
 *
 * @param {object} item
 *   The external autocomplete item to adapt.
 * @returns {object}
 *   The adapted autocomplete item.
 */
export function adaptExternalAutocompleteItem(item) {
  return new GenericAutocompleteItem(
    item.image,
    item.label,
    item.secondary,
    item.fillMessageName,
    item.fillMessageData
  );
}
