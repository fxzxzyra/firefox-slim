/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Checks a card number using its length and Luhn checksum.
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isCreditCardNumber(value) {
  if (typeof value !== "string") {
    return false;
  }
  const number = value.replace(/[-\s]/g, "");
  const len = number.length;
  if (len < 12 || len > 19) {
    return false;
  }

  if (!/^\d+$/.test(number)) {
    return false;
  }

  let total = 0;
  for (let i = 0; i < len; i++) {
    let ch = parseInt(number[len - i - 1], 10);
    if (i % 2 == 1) {
      // Double it, add digits together if > 10
      ch *= 2;
      if (ch > 9) {
        ch -= 9;
      }
    }
    total += ch;
  }
  return total % 10 == 0;
}
